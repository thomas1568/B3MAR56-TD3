import { createLocationSession } from './location-session.js?v=45';
import { createRouteProgress, GUIDANCE_CONFIG, locationSample } from './guidance.js?v=45';
import { validCoordinate, distanceBetween } from './routing.js?v=45';

export function createWalkingGuidance({
  container, places, router, getMap, getLeaflet, getRoute, installRoute, drawProgress,
  onStep, onOverview, onCompact, onChoosePlace, onManual, onStop, isActive,
}) {
  const q = selector => container.querySelector(selector);
  const sheet = q('.atlas-sheet');
  container.insertAdjacentHTML('beforeend', `
    <div id="guidanceInstruction" class="guidance-instruction" hidden>
      <span id="maneuverIcon" aria-hidden="true"></span>
      <div><strong id="maneuverDistance"></strong><span id="maneuverText" aria-live="polite"></span></div>
    </div>
    <section id="guidancePanel" class="guidance-panel" hidden aria-labelledby="guidanceHeading" data-no-swipe>
      <h2 class="sr-only" id="guidanceHeading" tabindex="-1">Guidage piéton</h2>
      <div id="guidanceLive" hidden>
        <p id="guidanceEstimate" class="guidance-estimate" aria-live="off"></p>
        <p id="guidanceTarget"></p>
        <p id="guidanceNotice" role="status"></p>
        <button id="guidanceRecalculate" type="button" hidden>Recalculer le trajet</button>
        <button id="guidanceResume" type="button" hidden>Reprendre le guidage</button>
        <button id="guidanceOpenStep" class="primary" type="button" hidden>Ouvrir l’étape</button>
        <div class="guidance-actions">
          <button id="guidanceRecenter" type="button" aria-label="Recentrer sur moi">Recentrer</button>
          <button id="guidanceOverview" type="button">Vue d’ensemble</button>
          <button id="guidanceStop" type="button">Arrêter</button>
        </div>
        <details id="guidanceOptions"><summary>Détails et options</summary>
        <p id="guidanceAccuracy" aria-live="off"></p>
        <div id="guidancePermissionHelp" class="small-note" hidden tabindex="-1">
          <strong>Vérifiez l’accès à la position pour ce site</strong>
          <p>Dans les autorisations de ce site, autorisez la localisation. Vérifiez aussi que votre navigateur a accès à la localisation dans les réglages du téléphone.</p>
          <p>Si vous avez déjà autorisé ce site, touchez « Réessayer la géolocalisation » pour demander une nouvelle position. Si le navigateur renvoie encore un refus, actualisez la page puis relancez le guidage. Votre profil est conservé.</p>
        </div>
        <div id="guidanceFallback" hidden>
          <p>Vous pouvez aussi ouvrir le trajet dans Google Maps ou préparer un départ sans GPS.</p>
          <a id="guidanceExternal" class="text-button" target="_blank" rel="noopener noreferrer">Continuer dans Google Maps ↗</a>
        </div>
        <button id="prepareWalking" class="text-button" type="button">Préparer sans GPS</button>
        <button id="guidanceChange" class="text-button" type="button">Changer de lieu</button>
        <button id="guidanceReload" type="button" hidden>Actualiser la page</button>
        </details>
      </div>
    </section>`);
  const panel = q('#guidancePanel'), reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let destination = null, tracker = null, wanted = false, following = false, suspended = false;
  let gpsSession = null, generation = 0, watchdog = null, pending = false, needsRoute = false, lastRecalculation = -Infinity;
  let fix = null, marker = null, circle = null, frame = 0, drawn = null, lastSnapshot = null, announced = '';
  let displayedFix = null;
  let mapBound = null, nearStart = [], firstCenter = true, resumeOnVisible = false;
  const metric = value => value >= 1000 ? (value / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' km' : Math.round(value / 5) * 5 + ' m';
  function say(text) {
    if (announced === text) return;
    announced = text; q('#guidanceNotice').hidden = text.startsWith('Guidage actif') || text === 'Vous êtes à proximité'; q('#guidanceNotice').textContent = text; q('#guidanceStatus').textContent = text;
  }
  function layout(show) {
    panel.hidden = !show; sheet.hidden = show; q('#guidanceInstruction').hidden = !show;
    q('#guidanceOptions').open = false;
    if (show) q('#guidanceOptions').append(q('#mapStatus'),q('#baseMapStatus'),q('#retryMap'));
    else {
      sheet.before(q('#mapStatus'));
      q('.atlas-list-view').append(q('#baseMapStatus'),q('#retryMap'));
    }
    container.classList.toggle('is-guiding', show);
    if (show) {
      onCompact(); sheet.hidden = true;
      q('.atlas-frame').inert = false;
    }
  }
  function neutralMarker() {
    marker?.getElement()?.classList.remove('has-heading');
  }
  function stopWatch() {
    neutralMarker();
    gpsSession?.stop(); gpsSession = null; clearInterval(watchdog); watchdog = null; cancelAnimationFrame(frame); frame = 0;
    container.dataset.tracking = 'false';
  }
  function bindMap() {
    const map = getMap(); if (!map || mapBound === map) return;
    mapBound = map;
    const suspendFollow = () => {
      if (!wanted) return;
      following = false; container.dataset.following = 'false';
      q('#guidanceRecenter').setAttribute('aria-pressed', 'false');
    };
    map.on('dragstart', suspendFollow);
    const el = map.getContainer();
    el.addEventListener('dblclick', suspendFollow);
    el.addEventListener('wheel', suspendFollow, { passive: true });
    el.addEventListener('keydown', event => { if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-'].includes(event.key)) suspendFollow(); });
    el.addEventListener('touchstart', event => { if (event.touches.length > 1) suspendFollow(); }, { passive: true });
  }
  function center(point = displayedFix?.coordinates) {
    const map = getMap(), L = getLeaflet();
    if (!map || !point || !following || !wanted || suspended || !isActive() || !fix || fix.state !== 'ok' || Date.now() - displayedFix.timestamp > GUIDANCE_CONFIG.maxAge) return;
    if (firstCenter) { firstCenter = false; map.setZoom(Math.max(map.getZoom(), 17), { animate:false }); }
    const rect = map.getContainer().getBoundingClientRect(), cover = panel.getBoundingClientRect();
    const top = q('#guidanceInstruction').getBoundingClientRect().bottom;
    const landscape = cover.left > rect.left + rect.width * .5;
    const x = landscape ? (cover.left - rect.left) / 2 : rect.width / 2;
    const y = (top + (landscape ? rect.bottom : cover.top)) / 2 - rect.top;
    const target = map.project([point[1], point[0]], map.getZoom());
    const offset = L.point(x - rect.width / 2, y - rect.height / 2);
    map.panTo(map.unproject(target.subtract(offset), map.getZoom()), { animate: false });
  }
  function paint(sample) {
    const map = getMap(), L = getLeaflet(); if (!map) return;
    displayedFix = sample;
    const to = [sample.coordinates[1], sample.coordinates[0]];
    if (!marker) {
      const pane = map.getPane('guidancePosition') || map.createPane('guidancePosition');
      pane.style.zIndex = '625'; pane.style.pointerEvents = 'none';
      marker = L.marker(to, {pane:'guidancePosition', keyboard:false, interactive:false,
        icon:L.divIcon({className:'guidance-user', iconSize:[22,22], iconAnchor:[11,11]})
      }).addTo(map);
      circle = L.circle(to, { radius: sample.accuracy, color: '#205e83', weight: 1, fillOpacity: .09, interactive: false, className: 'guidance-accuracy' }).addTo(map);
    }
    cancelAnimationFrame(frame);
    const dot = marker.getElement();
    dot.classList.toggle('has-heading', sample.heading != null);
    if (sample.heading != null) dot.style.setProperty('--heading', sample.heading + 'deg');
    const from = drawn || to, start = performance.now();
    const render = now => {
      const t = reduced.matches ? 1 : Math.min(1, (now - start) / GUIDANCE_CONFIG.interpolationMs);
      // Interpolate only between two received fixes; no extrapolated GPS samples.
      drawn = from.map((value, index) => value + (to[index] - value) * t);
      marker.setLatLng(drawn); circle.setLatLng(drawn); circle.setRadius(sample.accuracy);
      if (t < 1) frame = requestAnimationFrame(render); else frame = 0;
    };
    render(start);
    q('#guidanceAccuracy').textContent = 'Précision reçue : ± ' + Math.round(sample.accuracy) + ' m';
  }
  function preview(position) {
    const sample = locationSample(position);
    if (sample.state !== 'ok') return sample;
    paint(sample);
    return sample;
  }
  function instruction(distance, label, symbol) {
    q('#maneuverDistance').textContent = distance;
    if (q('#maneuverText').textContent !== label) q('#maneuverText').textContent = label;
    q('#maneuverIcon').textContent = symbol;
  }
  function arrive() {
    needsRoute = false; stopWatch(); following = false; container.dataset.following = 'false';
    container.dataset.guidanceState = 'arrived';
    instruction('Vous êtes à proximité', destination.title, '⚑');
    say('Vous êtes à proximité'); q('#guidanceEstimate').textContent = 'Guidage terminé';
    q('#guidanceRecalculate').hidden = true; q('#guidanceOpenStep').hidden = !destination.available;
  }
  function renderProgress(snapshot) {
    lastSnapshot = snapshot; drawProgress(snapshot);
    const next = snapshot.maneuver;
    const modifier = next?.modifier || '';
    const symbol = next?.type === 'arrive' ? '⚑' : modifier === 'uturn' ? '↶' :
      modifier.includes('left') ? '↰' : modifier.includes('right') ? '↱' : modifier === 'straight' ? '↑' : '•';
    instruction(next ? (next.ahead < 3 ? 'Maintenant' : 'Dans ' + metric(next.ahead)) : 'À pied',
      next?.label || 'Suivez le tracé sur la carte', symbol);
    q('#walkingProgress').hidden = false; q('#walkingProgress').value = snapshot.fraction * 100;
    q('#guidanceEstimate').textContent = (snapshot.duration < 60 ? '< 1 min' : Math.ceil(snapshot.duration / 60) + ' min') + ' · ' + metric(snapshot.distance);
    container.dataset.routeProgress = snapshot.progress.toFixed(1);
    container.dataset.guidanceState = snapshot.state;
  }
  async function calculateFrom(sample, own) {
    if (pending || own !== generation || !destination) return;
    pending = true; needsRoute = false; lastRecalculation = Date.now();
    if (!tracker) instruction('À pied', 'Calcul du trajet…', '•');
    say('Calcul de l’itinéraire piéton…'); q('#guidanceRecalculate').hidden = true;
    try {
      const result = await router.calculate(sample.coordinates, destination.coordinates);
      if (own !== generation || !wanted || suspended) return;
      tracker = createRouteProgress(result);
      installRoute(result, destination);
      renderProgress(tracker.update({ coords: { longitude: sample.coordinates[0], latitude: sample.coordinates[1], accuracy: sample.accuracy }, timestamp: sample.timestamp }));
      say('Guidage actif · distance restante estimée sur le tracé.');
      center();
    } catch (error) {
      if (own === generation && error.name !== 'AbortError') {
        if (!tracker) instruction('Trajet indisponible', 'Réessayez le calcul', '•');
        say(navigator.onLine === false ? 'Réseau indisponible. Réessayez le calcul quand la connexion revient.' : (error.message || 'Le calcul a échoué. Réessayez.'));
        q('#guidanceRecalculate').hidden = false; q('#guidanceFallback').hidden = false;
      }
    } finally { if (own === generation) pending = false; }
  }
  function accept(position, own) {
    if (own !== generation || !wanted || suspended || document.hidden || !isActive()) return;
    const sample = locationSample(position);
    if (sample.state === 'stale' || sample.state === 'invalid') { neutralMarker(); nearStart = []; tracker?.update(position); say('Position ancienne ou indisponible. En attente d’une mesure récente.'); return; }
    if (fix && sample.timestamp <= fix.timestamp) return;
    if (fix && sample.timestamp - fix.timestamp > GUIDANCE_CONFIG.maxAge) nearStart = [];
    fix = sample;
    if (sample.state === 'ok' && (!tracker || pending)) paint(sample);
    if (sample.state === 'imprecise') { neutralMarker(); tracker?.update(position); nearStart = []; say('Précision insuffisante. La progression reste inchangée.'); return; }
    q('#guidanceResume').hidden = true;
    if (needsRoute && sample.accuracy <= GUIDANCE_CONFIG.arrivalAccuracy &&
        distanceBetween(sample.coordinates, destination.coordinates) <= GUIDANCE_CONFIG.arrivalRadius) {
      if (!nearStart.length || sample.timestamp > nearStart.at(-1)) nearStart.push(sample.timestamp);
      if (nearStart.length > GUIDANCE_CONFIG.arrivalFixes) nearStart.splice(1, 1);
      center();
      q('#guidanceEstimate').textContent = 'Point à proximité';
      if (nearStart.length >= GUIDANCE_CONFIG.arrivalFixes && nearStart.at(-1) - nearStart[0] >= GUIDANCE_CONFIG.arrivalTime) {
        arrive();
      } else say('Vous semblez déjà à proximité. En attente de confirmation GPS.');
      return;
    }
    nearStart = [];
    if (needsRoute) { center(); return calculateFrom(sample, own); }
    if (pending || !tracker) return;
    const snapshot = tracker.update(position);
    if (['duplicate','stale','invalid'].includes(snapshot.state)) return;
    if (snapshot.state !== 'jump' && snapshot.state !== 'uncertain') { paint(sample); center(); }
    renderProgress(snapshot);
    if (snapshot.state === 'arrived') {
      arrive();
    } else if (snapshot.state === 'off-route') {
      say('Vous semblez vous éloigner du parcours');
      q('#guidanceRecalculate').hidden = false;
    } else if (snapshot.state === 'jump') {
      say(snapshot.reacquire ? 'Votre position a changé. Recalculez pour reprendre le trajet.' : 'Déplacement GPS à confirmer.');
      q('#guidanceRecalculate').hidden = !snapshot.reacquire;
    } else if (snapshot.state === 'uncertain') {
      say('Position à confirmer près du tracé. Progression conservée.');
    } else {
      say('Guidage actif · distance restante estimée sur le tracé.');
      q('#guidanceRecalculate').hidden = true;
    }
  }
  function startWatch() {
    stopWatch(); displayedFix = null; fix = null; nearStart = [];
    q('#guidancePermissionHelp').hidden = true;
    q('#guidanceResume').hidden = true;
    q('#guidanceResume').textContent = 'Reprendre le guidage';
    q('#guidanceReload').hidden = true;
    q('#guidanceFallback').hidden = true;
    const policy = document.permissionsPolicy || document.featurePolicy;
    const blocked = policy?.allowsFeature && !policy.allowsFeature('geolocation');
    if (!window.isSecureContext || blocked || !navigator.geolocation) {
      suspended = true; q('#guidanceOptions').open = true; q('#guidanceResume').hidden = false; q('#guidanceFallback').hidden = false;
      say(!window.isSecureContext ? 'La localisation nécessite une connexion HTTPS. Ouvrez le site avec son adresse sécurisée.' :
        blocked ? 'La localisation est bloquée dans cette fenêtre. Ouvrez le site directement dans Safari.' :
        'Géolocalisation indisponible dans ce navigateur. Le plan reste accessible.');
      return;
    }
    suspended = false; wanted = true; const own = ++generation;
    bindMap(); container.dataset.tracking = 'true'; container.dataset.following = String(following);
    q('#startGuidance').hidden = true; q('#stopGuidance').hidden = false;
    say('Recherche de votre position…');
    gpsSession = createLocationSession({
      geolocation: navigator.geolocation,
      onPosition(position) {
        if (own !== generation) return;
        q('#guidancePermissionHelp').hidden = true;
        q('#guidanceReload').hidden = true;
        return accept(position, own);
      },
      onError(error) {
        if (own !== generation || !wanted) return;
        stopWatch(); generation++; router.cancel(); pending = false; suspended = true;
        if (!tracker) needsRoute = true;
        q('#guidanceResume').hidden = false;
        q('#guidanceFallback').hidden = false; q('#guidanceOptions').open = true;
        q('#guidanceResume').textContent = 'Réessayer la géolocalisation';
        instruction('Guidage en pause', 'Position indisponible', '•');
        if (error?.code === 1) {
          q('#guidancePermissionHelp').hidden = false;
          q('#guidanceReload').hidden = false;
          say('Accès à la position refusé par le navigateur pour ce site.');
          q('#guidancePermissionHelp').focus({ preventScroll: true });
          q('#guidancePermissionHelp').scrollIntoView({ block: 'nearest', behavior: 'instant' });
        } else {
          say(error?.code === 3 ? 'Le délai de recherche de position est dépassé. Réessayez, si possible à l’extérieur.' :
            'Votre position est momentanément indisponible. Réessayez dans un endroit où le signal est meilleur.');
        }
      },
    });
    // Start in the click handler, without awaiting a permission query or a network request.
    gpsSession.start();
    if (!gpsSession?.active) return;
    watchdog = setInterval(() => {
      if (wanted && !suspended && fix && Date.now() - fix.timestamp > GUIDANCE_CONFIG.maxAge) {
        cancelAnimationFrame(frame); neutralMarker();
        say('Position ancienne. La progression est en pause jusqu’à une mesure récente.');
      }
    }, 3000);
  }
  function start({ existing = false, placeId } = {}) {
    if (!existing) destination = places.find(place => place.id === placeId);
    if (!destination || !validCoordinate(destination.coordinates)) { say('Destination sans coordonnées vérifiées. Choisissez un autre lieu.'); return; }
    stopWatch(); generation++; router.cancel(); pending = false; fix = null; nearStart = [];
    wanted = true; suspended = false; following = true; resumeOnVisible = false; firstCenter = true;
    lastSnapshot = null; container.dataset.guidanceState = 'waiting';
    instruction('À pied', 'Recherche de votre position…', '•');
    q('#guidanceRecenter').setAttribute('aria-pressed', 'true');
    tracker = existing && getRoute() ? createRouteProgress(getRoute()) : null;
    needsRoute = !tracker;
    q('#guidanceAccuracy').textContent = '';
    if (tracker) renderProgress(tracker.getState());
    else { installRoute(null, destination); container.dataset.routeProgress = '0'; q('#guidanceEstimate').textContent = 'Durée à estimer'; }
    layout(true); q('#guidanceLive').hidden = false;
    q('#guidanceTarget').textContent = 'Vers ' + destination.title;
    q('#guidanceExternal').href = 'https://www.google.com/maps/dir/?api=1&destination=' + destination.coordinates[1] + ',' + destination.coordinates[0] + '&travelmode=walking';
    q('#guidanceResume').hidden = true; q('#guidanceOpenStep').hidden = true;
    q('#guidanceRecalculate').hidden = true;
    q('#guidanceHeading').focus({ preventScroll: true });
    startWatch();
  }
  function stop(message = 'Guidage arrêté. Le trajet reste consultable.') {
    wanted = false; following = false; suspended = false; generation++; router.cancel(); pending = false; needsRoute = false;
    stopWatch(); container.dataset.following = 'false'; layout(false);
    q('#startGuidance').hidden = false; q('#stopGuidance').hidden = true;
    resumeOnVisible = false;
    if (message) say(message);
  }
  function pause() {
    if (!wanted || container.dataset.guidanceState === 'arrived') return;
    suspended = true; generation++; router.cancel(); pending = false; stopWatch();
    if (!tracker) needsRoute = true;
    q('#guidanceResume').hidden = false;
    say('Guidage en pause. Le navigateur peut suspendre le GPS en arrière-plan ou écran verrouillé. Reprenez avec une position récente.');
  }
  q('#guidanceChange').addEventListener('click', () => { stop(''); onChoosePlace(); });
  q('#prepareWalking').addEventListener('click', () => { stop(''); onManual(); });
  q('#guidanceStop').addEventListener('click', () => { stop(''); onStop(); });
  q('#guidanceExternal').addEventListener('click', pause);
  q('#guidanceReload').addEventListener('click', () => { stop(''); location.reload(); });
  q('#guidanceResume').addEventListener('click', () => { if (document.hidden || !isActive()) return; fix = null; startWatch(); });
  q('#guidanceRecenter').addEventListener('click', () => {
    following = true; container.dataset.following = 'true'; q('#guidanceRecenter').setAttribute('aria-pressed','true');
    if (!fix || fix.state !== 'ok' || Date.now() - fix.timestamp > GUIDANCE_CONFIG.maxAge) { say('En attente d’une position récente pour vous recentrer.'); return; }
    center();
  });
  q('#guidanceOverview').addEventListener('click', () => { following = false; firstCenter = false; container.dataset.following = 'false'; q('#guidanceRecenter').setAttribute('aria-pressed','false'); onOverview(); });
  q('#guidanceRecalculate').addEventListener('click', () => {
    if (pending || suspended) return;
    if (!fix || locationSample({ coords: { longitude: fix.coordinates[0], latitude: fix.coordinates[1], accuracy: fix.accuracy }, timestamp: fix.timestamp }).state !== 'ok') {
      say('Attendez une position récente et précise avant de recalculer.'); return;
    }
    if (Date.now() - lastRecalculation < GUIDANCE_CONFIG.recalculateCooldown) { say('Patientez quelques secondes avant un nouveau calcul.'); return; }
    // Keep the usable route until a replacement has been validated.
    calculateFrom(fix, generation);
  });
  q('#guidanceOpenStep').addEventListener('click', () => { if (!destination?.available) return; stop(''); onStep(destination.id); });
  function background() {
    if (!wanted || suspended || container.dataset.guidanceState === 'arrived') return;
    resumeOnVisible = true; pause();
  }
  function foreground() {
    if (resumeOnVisible && wanted && isActive() && !document.hidden) {
      resumeOnVisible = false; startWatch();
    }
  }
  document.addEventListener('visibilitychange', () => document.hidden ? background() : foreground());
  addEventListener('pagehide', background);
  addEventListener('pageshow', foreground);
  addEventListener('offline', () => { if (wanted) say('Réseau perdu. Le trajet chargé reste utilisable avec le GPS ; le recalcul attend la connexion.'); });
  const resize = new ResizeObserver(() => { if (wanted && following && fix && !suspended) center(); });
  resize.observe(q('#guidanceInstruction')); resize.observe(panel); resize.observe(container);
  return {
    startTo: placeId => start({ placeId }), stop, pause, preview, recenter: center,
    startExisting() {
      const route = getRoute(); if (!route) return;
      destination = places.find(place => place.id === route.destinationId);
      // A manually prepared route may target a known but future location; state it honestly.
      start({ existing: true });

    },
    getState: () => ({ tracking: Boolean(gpsSession?.active), wanted, suspended, following, destination: destination?.id, snapshot: lastSnapshot }),
    activate() { bindMap(); if (wanted && suspended && container.dataset.guidanceState !== 'arrived') say('Guidage en pause. Touchez « Reprendre le guidage » pour obtenir une position récente.'); },
  };
}
