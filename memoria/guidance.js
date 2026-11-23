import { validCoordinate, distanceBetween } from './routing.js?v=45';

// All lengths are metres, times milliseconds unless explicitly named seconds.
export const GUIDANCE_CONFIG = Object.freeze({
  maxAccuracy: 35, maxAge: 15000, maxSpeed: 3, maxStep: 80,
  jitter: 3, reverseDistance: 10, reverseFixes: 3,
  offRouteDistance: 30, offRouteFixes: 3, offRouteTime: 6000,
  arrivalRadius: 25, arrivalAccuracy: 20, arrivalRemaining: 40,
  arrivalFixes: 2, arrivalTime: 3000, interpolationMs: 350,
  recalculateCooldown: 10000,
});
export function nextPhysicalStop(stops, completedIds = []) {
  const done = new Set(completedIds);
  const candidates = stops.filter(s => s.available && validCoordinate(s.coordinates));
  const next = stops.find(s => !done.has(s.id));
  const destination = candidates.find(stop => !done.has(stop.id)) || null;
  return {
    destination,
    alternatives: candidates,
    reason: destination ? '' : !next ? 'Vous avez consulté toutes les étapes du parcours.' :
      !next.available ? next.title + ' est en préparation. Aucune prochaine étape disponible pour le moment.' :
      !validCoordinate(next.coordinates) ? 'Les coordonnées de ' + next.title + ' ne sont pas renseignées.' : '',
  };
}
export function routeGeometry(coordinates) {
  if (!Array.isArray(coordinates) || coordinates.length < 2 || !coordinates.every(validCoordinate)) throw Error('Géométrie de trajet invalide.');
  const cumulative = [0];
  for (let i = 1; i < coordinates.length; i++) cumulative.push(cumulative[i - 1] + distanceBetween(coordinates[i - 1], coordinates[i]));
  if (!cumulative.at(-1)) throw Error('Trajet sans longueur.');
  return { coordinates, cumulative, total: cumulative.at(-1) };
}
export function splitRoute(geometry, progress) {
  const { coordinates: c, cumulative: d, total } = geometry;
  const at = Math.max(0, Math.min(total, progress));
  let i = 1;
  while (i < c.length - 1 && d[i] < at) i++;
  const t = (at - d[i - 1]) / (d[i] - d[i - 1] || 1);
  const point = [c[i - 1][0] + (c[i][0] - c[i - 1][0]) * t, c[i - 1][1] + (c[i][1] - c[i - 1][1]) * t];
  return { point, traveled: [...c.slice(0, i), point], remaining: [point, ...c.slice(i)] };
}
function projections(point, geometry) {
  const k = Math.cos(point[1] * Math.PI / 180), result = [];
  const { coordinates: c, cumulative: d } = geometry;
  for (let i = 1; i < c.length; i++) {
    const a = c[i - 1], b = c[i], dx = (b[0] - a[0]) * k, dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * k * dx + (point[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    result.push({ progress: d[i - 1] + t * (d[i] - d[i - 1]), distance: distanceBetween(point, p) });
  }
  return result;
}
export function locationSample(position, now = Date.now(), config = GUIDANCE_CONFIG) {
  const coordinates = [position?.coords?.longitude, position?.coords?.latitude];
  const accuracy = position?.coords?.accuracy, timestamp = position?.timestamp;
  if (!validCoordinate(coordinates) || !Number.isFinite(accuracy) || accuracy < 0) return { state: 'invalid' };
  if (!Number.isFinite(timestamp) || now - timestamp > config.maxAge || timestamp > now + 1000) return { state: 'stale' };
  const { heading, speed } = position.coords;
  const reliableHeading = accuracy <= 15 && Number.isFinite(speed) && speed >= .8 && speed <= 3 &&
    Number.isFinite(heading) && heading >= 0 && heading < 360;
  return { state: accuracy > config.maxAccuracy ? 'imprecise' : 'ok', coordinates, accuracy, timestamp, heading: reliableHeading ? heading : null };
}
export function createRouteProgress(route, options = {}) {
  const config = { ...GUIDANCE_CONFIG, ...options }, geometry = routeGeometry(route.coordinates);
  // IGN maneuvers apply at the start of each step. Match their vertices in travel
  // order so a repeated coordinate at a crossing belongs to the correct pass.
  const maneuvers = [];
  let vertex = 0;
  for (const step of route.steps || []) {
    if (!validCoordinate(step.coordinate)) continue;
    const index = geometry.coordinates.findIndex((point, i) => i >= vertex && distanceBetween(point, step.coordinate) < 1.5);
    if (index < 0) continue;
    vertex = index;
    if (step.type && step.type !== 'depart') maneuvers.push({ step, at: geometry.cumulative[index] });
  }
  let progress = 0, last = null, seenTime = -Infinity, reverse = [];
  let off = null, arrivals = null, jumps = null;
  function observe(series, timestamp) {
    return { since: series?.since ?? timestamp, count: (series?.count || 0) + 1 };
  }
  function jump(timestamp) {
    reverse = []; arrivals = null;
    jumps = observe(jumps, timestamp);
    return snapshot('jump', {reacquire: jumps.count >= config.offRouteFixes && timestamp - jumps.since >= config.offRouteTime});
  }
  function snapshot(state, extra = {}) {
    const fraction = Math.min(1, progress / geometry.total);
    const next = maneuvers.find(maneuver => maneuver.at > progress || maneuver.step.type === 'arrive');
    const maneuver = next ? { ...next.step, ahead: Math.max(0, next.at - progress) } : null;
    return { state, progress, fraction, maneuver, geometryRemaining: geometry.total - progress,
      distance: (route.distance || geometry.total) * (1 - fraction),
      duration: route.duration > 0 ? route.duration * (1 - fraction) : (geometry.total - progress) / 1.2,
      ...splitRoute(geometry, progress), ...extra };
  }
  return {
    geometry,
    getState: () => snapshot('waiting'),
    update(position, now = Date.now()) {
      const fix = locationSample(position, now, config);
      if (fix.state !== 'ok') { off = null; jumps = null; reverse = []; arrivals = null; return snapshot(fix.state); }
      if (fix.timestamp <= seenTime) return snapshot('duplicate');
      if (fix.timestamp - seenTime > config.maxAge) { off = null; jumps = null; reverse = []; arrivals = null; }
      seenTime = fix.timestamp;
      const elapsed = last ? Math.max(0, (fix.timestamp - last.timestamp) / 1000) : 0;
      const window = Math.min(config.maxStep, Math.max(20, config.maxSpeed * Math.min(15, elapsed) + fix.accuracy * .5));
      const candidates = projections(fix.coordinates, geometry);
      const nearest = candidates.reduce((a, b) => a.distance < b.distance ? a : b);
      const corridor = Math.max(config.offRouteDistance, fix.accuracy * 1.5);
      if (nearest.distance > corridor) {
        off = observe(off, fix.timestamp); jumps = null; reverse = []; arrivals = null;
        // Keep the last actual fix for speed checks, never move route progress off the path.
        last = fix;
        return snapshot(off.count >= config.offRouteFixes && fix.timestamp - off.since >= config.offRouteTime ? 'off-route' : 'uncertain', { crossTrack: nearest.distance });
      }
      off = null;
      // A teleport or a long gap cannot silently skip a section. Recalculation reacquires.
      if (last && distanceBetween(last.coordinates, fix.coordinates) > window + Math.min(20, fix.accuracy)) {
        return jump(fix.timestamp);
      }
      const anchor = reverse.at(-1) ?? progress;
      const local = candidates.filter(c => !last || Math.abs(c.progress - anchor) <= window);
      const score = c => c.distance + (last ? Math.abs(c.progress - anchor) * .15 : c.progress * .0001);
      const match = local.sort((a, b) => score(a) - score(b))[0];
      if (!match || match.distance > corridor) return jump(fix.timestamp);
      jumps = null;
      last = fix;
      const delta = match.progress - progress;
      if (delta < -Math.max(config.reverseDistance, fix.accuracy)) {
        if (reverse.length && match.progress > reverse.at(-1) + config.jitter) reverse = [];
        reverse.push(match.progress);
        if (reverse.length >= config.reverseFixes) { progress = match.progress; reverse = []; }
      } else {
        reverse = [];
        if (delta > Math.max(config.jitter, fix.accuracy * .5) || !progress) progress = Math.max(progress, match.progress);
      }
      const near = fix.accuracy <= config.arrivalAccuracy &&
        distanceBetween(fix.coordinates, route.end || route.coordinates.at(-1)) <= config.arrivalRadius &&
        geometry.total - progress <= config.arrivalRemaining;
      arrivals = near ? observe(arrivals, fix.timestamp) : null;
      const arrived = arrivals && arrivals.count >= config.arrivalFixes && fix.timestamp - arrivals.since >= config.arrivalTime;
      return snapshot(arrived ? 'arrived' : 'on-route', { crossTrack: match.distance });
    },
  };
}
