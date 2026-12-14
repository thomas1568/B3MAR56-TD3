import { CITIES, stopCount } from '../content/cities.js?v=51';
import { directionsURL } from './immersive-map.js?v=55';
import { loadLeaflet } from './leaflet-loader.js?v=33';
import { MAP_CONFIG } from './config.js?v=53';

const icon = name => `<svg class="icon" aria-hidden="true"><use href="#icon-${name}"/></svg>`;
export const cityURL = city => '#ville/' + city.id;
export const walkURL = (city, index) => '#balade/' + city.id + '?etape=' + (index + 1);
export const mapURL = city => '#carte?ville=' + city.id;

export function cityCards() {
  return CITIES.map(city => {
    const available = city.id === 'corti';
    const tag = available ? 'a' : 'article';
    const coverURL = new URL('../' + city.cover, import.meta.url).href;
    return `<${tag} class="destination-card${available ? '' : ' is-locked'}" data-city="${city.id}" style="--city-photo:url('${coverURL}')" ${available ? `href="${cityURL(city)}"` : ''}>
      <span class="destination-region">${available ? stopCount(city) : 'Prochainement'}</span>
      <span class="card-symbol" aria-hidden="true">${icon(available ? 'arrow' : 'lock')}</span>
      <h2 class="glass-title">${city.name}</h2>
    </${tag}>`;
  }).join('');
}

function photoCredit(photo) {
  return `<span><a href="${photo.source}" target="_blank" rel="noopener noreferrer">${photo.author}</a> · <a href="${photo.licenseURL}" target="_blank" rel="noopener noreferrer">${photo.license}</a></span>`;
}

function photoFigure(photo, showCredit = true) {
  return `<figure class="travel-photo"><img loading="lazy" decoding="async" src="${photo.src}" alt="${photo.alt}">
    ${showCredit ? `<figcaption>${photoCredit(photo)}</figcaption>` : ''}</figure>`;
}

export function cityDetail(city) {
  const start = city.id === 'corti' ? '#etape/iut' : walkURL(city,0);
  const panorama = city.panorama ?? { src: city.cover, alt: city.alt };
  return `<article class="city-profile">
    <div class="city-panorama">
      <img src="${panorama.src}" alt="${panorama.alt}" fetchpriority="high">
      <div class="city-blur" aria-hidden="true"><img src="${panorama.src}" alt=""></div>
    </div>
    <a class="city-close" href="#parcourir" aria-label="Retour aux villes">${icon('close')}</a>
    <p class="city-location">${icon('pin')} ${city.region}</p>
    <div class="city-info">
      <h1 id="cityTitle">${city.name}</h1><p class="city-theme">${city.theme}</p>
      <div class="city-actions"><a class="start-walk" href="${start}">Commencer ${icon('arrow')}</a><a class="map-circle" href="${mapURL(city)}" aria-label="Voir ${city.name} sur la carte">${icon('map')}</a></div>
      <dl class="city-stats"><div><dt>${city.stops.length === 1 ? 'Étape' : 'Étapes'}</dt><dd>${city.stops.length}</dd></div><div><dt>Durée estimée</dt><dd>${city.minutes} <small>min</small></dd></div></dl>
      <div class="city-intro"><p>${city.description}</p><small>La durée inclut les pauses de découverte.</small>
        <details><summary>Crédits photos</summary>${city.photos.map(photo => `<p>${photo.title} · ${photoCredit(photo)}</p>`).join('')}</details>
      </div>
    </div>
    <section class="city-gallery" aria-label="${city.name} en images"><div class="photo-grid">${city.photos.map(photo => photoFigure(photo,false)).join('')}</div></section>
  </article>`;
}

export function walkDetail(city, index) {
  const stop = city.stops[index];
  const last = index === city.stops.length - 1;
  return `<a class="walk-back" href="${cityURL(city)}">← ${city.name}</a>
    <div class="walk-layout"><div class="walk-visual">${photoFigure(stop.photo)}</div><section>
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
        map.attributionControl.setPrefix(false);
        L.tileLayer(MAP_CONFIG.tilesURL,{maxZoom:19, attribution:MAP_CONFIG.tilesAttribution}).on('tileerror', () => { message.textContent = 'Fond de carte indisponible. Les étapes restent accessibles ci-dessous.'; }).addTo(map);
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
