import { CITIES, stopCount } from '../content/cities.js';
import { directionsURL } from './immersive-map.js?v=45';
import { loadLeaflet } from './leaflet-loader.js?v=33';
import { MAP_CONFIG } from './config.js?v=33';

const icon = name => `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"/></svg>`;
export const cityURL = city => '#ville/' + city.id;
export const walkURL = (city, index) => '#balade/' + city.id + '?etape=' + (index + 1);
export const mapURL = city => '#carte?ville=' + city.id;

export function cityCards() {
  return CITIES.map(city => `<a class="destination-card" data-city="${city.id}" href="${cityURL(city)}">
    <img src="${city.cover}" alt="" decoding="async">
    <span class="destination-region"><span class="card-locality">${city.region}</span><span class="card-itinerary">${stopCount(city)} · ≈ ${city.minutes} min</span></span><span class="round-arrow" aria-hidden="true">${icon('arrow')}</span>
    <h3 class="glass-title">${city.name}</h3>
  </a>`).join('');
}

function photoFigure(photo, showTitle = true) {
  return `<figure class="travel-photo"><img loading="lazy" decoding="async" src="${photo.src}" alt="${photo.alt}">
    <figcaption>${showTitle ? `<strong>${photo.title}</strong>` : ''}<span><a href="${photo.source}" target="_blank" rel="noopener noreferrer">${photo.author}</a> · <a href="${photo.licenseURL}" target="_blank" rel="noopener noreferrer">${photo.license}</a></span></figcaption></figure>`;
}

export function cityDetail(city) {
  const start = city.id === 'corti' ? '#etape/iut' : walkURL(city,0);
  return `<article class="city-profile">
    <div class="city-panorama"><img src="${city.photos[0].src}" alt="${city.photos[0].alt}"></div>
    <a class="city-close" href="#parcourir" aria-label="Retour aux villes">${icon('close')}</a>
    <div class="city-info"><p class="city-region">${icon('pin')} ${city.region}</p>
      <h1 id="cityTitle">${city.name}</h1><p class="city-theme">${city.theme}</p>
      <div class="city-actions"><a class="start-walk" href="${start}">Commencer ${icon('arrow')}</a><a class="map-circle" href="${mapURL(city)}" aria-label="Voir ${city.name} sur la carte">${icon('map')}</a></div>
      <dl class="city-stats"><div><dt>Étapes du parcours</dt><dd>${city.stops.length}</dd></div><div><dt>Durée estimée</dt><dd>${city.minutes} <small>min</small></dd></div></dl>
    </div></article>
    <div class="city-editorial"><section class="city-intro"><h2>Le parcours</h2><p>${city.description}</p><small>La durée inclut les pauses de découverte.</small></section>
    <section class="city-gallery"><h2>${city.name} en images</h2><div class="photo-grid">${city.photos.map(photo => photoFigure(photo)).join('')}</div></section></div>`;
}

export function walkDetail(city, index) {
  const stop = city.stops[index];
  const last = index === city.stops.length - 1;
  return `<a class="walk-back" href="${cityURL(city)}">← ${city.name}</a>
    <div class="walk-layout"><div class="walk-visual">${photoFigure(stop.photo,false)}</div><section>
    <p class="city-region">${icon('route')} Étape ${index + 1} sur ${city.stops.length}</p><h1>${stop.title}</h1>
    <p>${stop.description}</p><a class="walk-directions" href="${directionsURL(stop)}" target="_blank" rel="noopener noreferrer">${icon('pin')} Itinéraire à pied ↗</a>
    <div class="walk-controls">${index ? `<a href="${walkURL(city,index - 1)}">Précédente</a>` : ''}
    <a class="start-walk" href="${last ? cityURL(city) : walkURL(city,index + 1)}">${last ? 'Terminer le parcours' : 'Étape suivante'} ${icon('arrow')}</a></div>
    </section></div>`;
}

export function createCoastalMap(host) {
  const stage = host.querySelector('.coastal-stage'), list = host.querySelector('.coastal-stops'), message = host.querySelector('[role=status]');
  let map, markers, generation = 0;
  async function show(city) {
    const current = ++generation;
    list.innerHTML = city.stops.map((stop, i) => `<a href="${walkURL(city,i)}"><span>${i+1}</span> ${stop.title} ${icon('arrow')}</a>`).join('');
    host.querySelector('h2').textContent = city.name;
    stage.setAttribute('aria-label', 'Carte de ' + city.name);
    message.textContent = '';
    try {
      const L = await loadLeaflet();
      if (generation !== current || host.hidden) return;
      if (!map) {
        map = L.map(stage,{zoomControl:false,scrollWheelZoom:true});
        L.control.zoom({position:'topright'}).addTo(map);
        map.attributionControl.setPrefix(false);
        L.tileLayer(MAP_CONFIG.tilesURL,{maxZoom:19, attribution:'<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>'}).on('tileerror', () => { message.textContent = 'Fond de carte indisponible. Les étapes restent accessibles ci-dessous.'; }).addTo(map);
        markers = L.layerGroup().addTo(map);
      }
      markers.clearLayers();
      const bounds = [];
      city.stops.forEach((stop, i) => {
        const point = [stop.coordinates[1],stop.coordinates[0]];
        bounds.push(point);
        const link = document.createElement('a'); link.href = walkURL(city,i); link.textContent = stop.title;
        L.marker(point,{title:stop.title,icon:L.divIcon({className:'coastal-marker',html:String(i+1),iconSize:[32,32]})}).addTo(markers).bindPopup(link);
      });
      map.invalidateSize();
      map.fitBounds(bounds,{paddingTopLeft:[32,100],paddingBottomRight:[32,Math.min(290,stage.clientHeight*.39)],maxZoom:17,animate:false});
    } catch { if (generation === current) message.textContent = 'La carte est indisponible. Retrouvez les étapes ci-dessous.'; }
  }
  return { show };
}
