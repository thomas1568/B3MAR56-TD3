import { nextPhysicalStop } from './guidance.js?v=45';
import { createWalkingGuidance } from './walking-guidance.js?v=53';
import { CORTE_STOPS, CORTE_PHOTOS, IUT_PHOTO, photoVariants } from '../content/corte.js?v=33';
import { MAP_CONFIG } from './config.js?v=53';
import { loadLeaflet } from './leaflet-loader.js?v=33';
import { createWalkingRouter, validCoordinate, distanceBetween } from './routing.js?v=45';

export const MAP_PLACES = CORTE_STOPS.map(stop=>({...stop,kind:'step',photo:stop.id==='iut'?IUT_PHOTO:CORTE_PHOTOS.find(p=>p.id===stop.id)||null}));
export const directionsURL = place => `https://www.google.com/maps/dir/?api=1&destination=${place.coordinates[1]},${place.coordinates[0]}&travelmode=walking`;
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function filterMapPlaces(places,text='',filter='all'){const needle=normalize(text.trim());return places.filter(p=>(filter==='all'||p.kind===filter)&&normalize([p.title,p.subtitle||'',p.description,...p.coordinates].join(' ')).includes(needle));}
const icon=n=>`<svg class="icon" aria-hidden="true"><use href="#icon-${n}"/></svg>`;
const metric=m=>m>=1000?(m/1000).toLocaleString('fr-FR',{maximumFractionDigits:1})+' km':Math.round(m)+' m';
const clock=s=>s<60?'Moins d’une minute':Math.ceil(s/60)+' min';
export function createImmersiveMap(container,{onStep,onComing,onSelection=()=>{}}) {
  container.dataset.map='';container.dataset.sheet='compact';
  container.innerHTML=`
    <div id="walkingMap" class="atlas-frame" role="region" aria-label="Carte de Corte et itinéraire piéton"></div>
    <h1 id="routeTitle" class="sr-only" tabindex="-1">Parcours</h1>
    <div class="atlas-controls" role="group" aria-label="Commandes du plan"><button id="map-in" type="button" aria-label="Agrandir la carte">+</button><button id="map-out" type="button" aria-label="Réduire la carte">−</button><button id="map-reset" type="button" aria-label="Recentrer sur le parcours">${icon('fit')}</button><button id="map-locate" type="button" aria-label="Utiliser ma position sur la carte">${icon('pin')}</button></div>
    <p id="mapStatus" class="map-feedback" role="status">Le plan se chargera à l’ouverture du parcours.</p>
    <aside class="atlas-sheet" data-position="compact" aria-labelledby="sheetTitle" data-no-swipe>
      <button id="guideNext" class="primary" type="button">${icon('route')} Guider</button>
      <button class="sheet-handle" type="button" aria-controls="sheetContent" aria-expanded="false" aria-label="Développer la liste des lieux"><span aria-hidden="true"></span>Les lieux</button>
      <div class="sheet-heading"><div><p class="eyebrow">2 ÉTAPES</p><h2 id="sheetTitle">Les lieux de Corte</h2><p id="mapResults" role="status">Une première étape disponible</p></div><button class="sheet-close" type="button" aria-label="Réduire le panneau" hidden>${icon('chevron')}</button></div>
      <div class="sheet-positions" role="group" aria-label="Affichage du parcours"><button type="button" data-position="compact" aria-pressed="true">Aperçu</button><button type="button" data-position="list" aria-pressed="false">Les lieux</button><button type="button" data-position="detail" aria-pressed="false">La fiche</button></div>
      <div id="sheetContent" class="sheet-content">
        <div class="atlas-list-view"><form class="atlas-search" role="search">${icon('search')}<label class="sr-only" for="mapSearch">Rechercher un lieu</label><input id="mapSearch" type="search" placeholder="Rechercher un lieu" autocomplete="off"><button id="clearMapSearch" type="button" aria-label="Effacer la recherche" hidden>${icon('close')}</button></form><ol class="atlas-list" aria-label="Lieux du parcours"></ol><div class="atlas-empty" hidden><h3>Aucun lieu trouvé</h3><p>Essayez « IUT » ou « Palazzu ».</p><button id="resetMapFilters" type="button">Afficher tous les lieux</button></div>
          <section class="route-progress-block" aria-labelledby="routeProgressTitle"><p class="eyebrow">VOTRE DÉCOUVERTE</p><h3 id="routeProgressTitle">Corte, une ville de savoir</h3><p><strong id="routeCount">0 / 5</strong> repères consultés à l’IUT</p><progress id="routeProgress" max="5" value="0" aria-label="Repères de l’IUT consultés"></progress><p id="routeDescription">Votre découverte commence sur le campus Grimaldi.</p><button id="routeStartButton" class="primary" type="button">Découvrir l’étape ${icon('arrow')}</button></section>
          <p id="nextStopNotice" class="small-note" hidden></p><p id="baseMapStatus" class="small-note" role="status" hidden></p><button id="retryMap" type="button" hidden>Recharger le fond de carte</button>
          <p class="small-note">Votre position apparaît uniquement après votre autorisation.</p>
        </div>
        <article class="atlas-detail" hidden aria-labelledby="mapPlaceTitle"><div class="atlas-detail-header"><button class="detail-back text-button" type="button">← Les lieux</button><button class="detail-close icon-button" type="button" aria-label="Fermer la fiche">${icon('close')}</button></div>
          <span class="map-stop-status status-pill"></span><h3 id="mapPlaceTitle" tabindex="-1"></h3><button id="planWalking" class="primary" type="button">Y aller</button>
          <button id="manualWalking" type="button">Choisir un départ manuel</button>
          <figure class="atlas-photo"><img class="atlas-photo-image" alt="" width="640" height="420" hidden><div class="atlas-photo-missing">${icon('camera')}<span>Photographie du lieu à fournir</span></div><figcaption class="atlas-photo-credit"></figcaption></figure>
          <p class="map-place-description"></p><dl class="atlas-facts"></dl>
          <p class="small-note">Le GPS démarre avec votre autorisation. Votre position est transmise à l’IGN pour calculer ce trajet, sans historique enregistré.</p><button class="atlas-start" type="button"></button><a class="atlas-directions text-button" target="_blank" rel="noopener noreferrer">Ouvrir un plan externe ↗</a>
        </article>
        <section class="walking-planner" hidden aria-labelledby="walkingTitle">
          <div class="atlas-detail-header"><button id="walkingBack" class="text-button" type="button">← Le lieu</button><button id="closeWalking" class="icon-button" type="button" aria-label="Fermer le panneau d’itinéraire">${icon('close')}</button></div>
          <p class="eyebrow">ITINÉRAIRE À PIED</p><h3 id="walkingTitle" tabindex="-1">Préparer mon trajet</h3><p id="walkingDestination"></p>
          <form id="walkingForm"><label for="walkingStart">Votre départ</label><select id="walkingStart"></select>
            <div id="customStartFields" hidden><label for="startLatitude">Latitude du départ</label><input id="startLatitude" type="number" min="-90" max="90" step="any" inputmode="decimal" placeholder="42.300000"><label for="startLongitude">Longitude du départ</label><input id="startLongitude" type="number" min="-180" max="180" step="any" inputmode="decimal" placeholder="9.150000"></div>
            <div class="button-row"><button id="useWalkingLocation" type="button">${icon('pin')} Ma position</button><button id="pickStart" type="button">Choisir sur le plan</button></div><p class="small-note">Votre position est transmise à l’IGN uniquement pour ce trajet. Vous pouvez choisir un départ manuellement.</p>
            <button id="calculateWalking" class="primary" type="submit">Calculer le trajet</button><button id="cancelWalkingRequest" type="button" hidden>Annuler le calcul</button>
          </form><p id="walkingStatus" class="form-message" role="status" aria-live="polite"></p>
          <div id="walkingResult" hidden><div class="walking-summary"><strong id="walkingDistance"></strong><span id="walkingDuration"></span></div><p id="walkingSource" class="small-note"></p><p id="walkingAccess" class="small-note"></p>
            <details open><summary>Les indications du trajet</summary><ol id="walkingInstructions" class="walking-instructions"></ol></details>
            <button id="startGuidance" class="primary" type="button">Démarrer le guidage</button><button id="stopGuidance" type="button" hidden>Arrêter le suivi</button><button id="recalculateWalking" type="button" hidden>Recalculer depuis ma position</button>
            <progress id="walkingProgress" max="100" value="0" aria-label="Avancement le long du trajet" hidden></progress><p id="guidanceStatus" role="status"></p><button id="clearWalking" class="text-button" type="button">Effacer cet itinéraire</button>
          </div>
        </section>
      </div>
    </aside>`;
  const q=s=>container.querySelector(s),sheet=q('.atlas-sheet'),desktop=matchMedia('(min-width:900px)');
  const router=createWalkingRouter();let L=null,map=null,tileLayer=null,loaded=false,loading=null,active=false,selected=null,position='compact',planner=false,pickMode=false;
  let route=null,routeLayer=null,startLayer=null,fallback=null,lastLocation=null,requestId=0,tileErrors=0;
  let traveledLayer=null,remainingLayer=null,localPlanRequest=null;
  const markers=new Map(),items=new Map();let origin=null,drag=null,suppressClick=false;
  const latlng=p=>[p[1],p[0]];
  const guidance=createWalkingGuidance({
    container,places:MAP_PLACES,router,getMap:()=>map,getLeaflet:()=>L,getRoute:()=>route,
    onStep,onOverview:fit,onCompact:()=>setPosition('compact'),onChoosePlace:()=>{planner=false;setPosition('list',{focus:true});},onManual:()=>openPlanner(),onStop:()=>{clearRoute();planner=false;setPosition('list',{focus:true});},isActive:()=>active,
    installRoute(result,destination){
      if(routeLayer)map?.removeLayer(routeLayer);if(startLayer)map?.removeLayer(startLayer);
      routeLayer=null;startLayer=null;traveledLayer=null;remainingLayer=null;route=null;
      q('#walkingResult').hidden=true;
      if(result){route={...result,destinationId:destination.id};selected=destination;q('#walkingDestination').textContent='Arrivée · '+destination.title;drawRoute(result);presentRoute(result);q('#walkingResult').hidden=false;}
    },
    drawProgress(snapshot){
      traveledLayer?.setLatLngs(snapshot.traveled.map(latlng));
      remainingLayer?.setLatLngs(snapshot.remaining.map(latlng));
    },
  });
  function presentRoute(result) {
      q('#walkingDistance').textContent=metric(result.distance);q('#walkingDuration').textContent=clock(result.duration)+' estimées';q('#walkingSource').textContent=result.source+(result.version?' · données du '+result.version:'')+' · profil piéton';
      q('#walkingAccess').textContent='Le tracé rejoint le réseau connu. Vérifiez l’accès final au lieu sur place.';q('#walkingInstructions').replaceChildren(...result.steps.map(s=>{const li=document.createElement('li');const label=document.createElement('span'),length=document.createElement('small');label.textContent=s.label;length.textContent=metric(s.distance);li.append(label,length);return li;}));if(!result.steps.length){const li=document.createElement('li');li.textContent='Le service ne fournit pas d’instructions détaillées pour ce trajet.';q('#walkingInstructions').append(li);}
  }
  function drawRoute(result) {
    if(!map)return;
    if(routeLayer)map.removeLayer(routeLayer);
    routeLayer=L.layerGroup().addTo(map);
    L.polyline(result.coordinates.map(latlng),{color:'#f5f1e9',weight:11,opacity:1,interactive:false,className:'guidance-route-outline'}).addTo(routeLayer);
    traveledLayer=L.polyline([],{color:'#b96f48',weight:6,opacity:1,interactive:false,className:'guidance-route-traveled'}).addTo(routeLayer);
    remainingLayer=L.polyline(result.coordinates.map(latlng),{color:'#4e8595',weight:7,opacity:1,interactive:false,className:'guidance-route-remaining'}).addTo(routeLayer);
    L.circleMarker(latlng(result.coordinates.at(-1)),{radius:8,color:'#fff',weight:3,fillColor:'#38583b',fillOpacity:1,interactive:false}).bindTooltip('Arrivée').addTo(routeLayer);
    if(startLayer)map.removeLayer(startLayer);
    startLayer=L.circleMarker(latlng(result.coordinates[0]),{radius:7,color:'#273B31',weight:3,fillColor:'#F4F0E8',fillOpacity:1}).bindTooltip('Départ').addTo(map);
  }
  function status(text,error=false){q('#walkingStatus').textContent=text;q('#walkingStatus').classList.toggle('is-error',error);}
  function setPosition(next,{focus=false}={}) {

    if(next==='detail'&&!selected)select('iut',{open:false,notify:false});
    position=next;sheet.dataset.position=next;container.dataset.sheet=next;
    for(const b of sheet.querySelectorAll('[data-position]'))b.setAttribute('aria-pressed',String(b.dataset.position===next));
    q('.sheet-handle').setAttribute('aria-expanded',String(next!=='compact'));q('.sheet-close').hidden=next==='compact';
    q('.atlas-list-view').hidden=next==='detail';q('.atlas-detail').hidden=next!=='detail'||planner;q('.walking-planner').hidden=next!=='detail'||!planner;
    const cover=!desktop.matches&&next==='detail';
    q('.atlas-controls').inert=!desktop.matches&&next!=='compact';q('.atlas-frame').inert=cover;
    for(const m of markers.values())if(m.getElement())m.getElement().tabIndex=!desktop.matches&&next!=='compact'?-1:0;
    sheet.style.removeProperty('--drag-offset');sheet.classList.remove('is-dragging');
    if(focus)(planner?q('#walkingTitle'):next==='detail'?q('#mapPlaceTitle'):q('.atlas-list button'))?.focus({preventScroll:true});
  }
  function closeDetail(){planner=false;setPosition('list');const target=items.get(selected?.id)||q('.atlas-list button');target?.focus({preventScroll:true});target?.scrollIntoView({block:'start',behavior:'instant'});}
  function fact(label,value){const wrap=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;wrap.append(dt,dd);return wrap;}
  function select(id,{open=true,notify=true}={}) {
    if(guidance.getState().wanted)guidance.stop('');
    if(id==='fixed-gps')id='iut';
    const place=MAP_PLACES.find(p=>p.id===id);
    if(!place){requestId++;router.cancel();stopTracking('');selected=null;planner=false;pickMode=false;route=null;if(routeLayer)map?.removeLayer(routeLayer);if(startLayer)map?.removeLayer(startLayer);q('#walkingResult').hidden=true;q('#calculateWalking').disabled=false;q('#cancelWalkingRequest').hidden=true;status('');
      for(const item of items.values())item.setAttribute('aria-pressed','false');for(const m of markers.values()){m.getElement()?.setAttribute('aria-pressed','false');m.getElement()?.classList.remove('is-selected');}
      q('#mapResults').textContent='Lieu introuvable. Choisissez un lieu dans la liste.';setPosition('list',{focus:true});return false;}
    if(selected && selected.id!==place.id){requestId++;router.cancel();q('#calculateWalking').disabled=false;q('#cancelWalkingRequest').hidden=true;status('');}
    selected=place;planner=false;
    if(route && route.destinationId!==place.id){stopTracking('');route=null;if(routeLayer)map?.removeLayer(routeLayer);if(startLayer)map?.removeLayer(startLayer);q('#walkingResult').hidden=true;}
    for(const [key,item]of items)item.setAttribute('aria-pressed',String(key===id));
    for(const [key,m]of markers){const node=m.getElement();node?.setAttribute('aria-pressed',String(key===id));node?.classList.toggle('is-selected',key===id);}
    q('#mapPlaceTitle').textContent=place.title;q('.map-place-description').textContent=place.description;
    q('.map-stop-status').textContent=`Étape ${place.number} · ${place.available?'Disponible':'À venir'}`;q('.map-stop-status').classList.toggle('coming',place.kind==='step'&&!place.available);
    q('.atlas-facts').replaceChildren(fact('Coordonnées',place.coordinates[1].toFixed(6)+', '+place.coordinates[0].toFixed(6)),fact('Sur place',place.practical||'Horaires et conditions d’accès non renseignés.'),fact('Parcours',place.kind==='step'?place.subtitle:place.stepId?CORTE_STOPS.find(p=>p.id===place.stepId)?.title||'Étape à confirmer':'Étape associée à documenter.'));
    const image=q('.atlas-photo-image'),missing=q('.atlas-photo-missing'),credit=q('.atlas-photo-credit');image.hidden=true;image.removeAttribute('src');missing.hidden=false;credit.replaceChildren();
    if(place.photo){const p=place.photo;image.onload=()=>{if(selected?.id===place.id){image.hidden=false;missing.hidden=true;}};image.onerror=()=>{image.hidden=true;missing.hidden=false;};image.alt=p.alt;image.style.objectPosition=p.position;image.srcset=photoVariants(p).srcset;image.sizes='(max-width:899px) 85vw, 320px';image.src=p.src;
      if(p.credit)credit.textContent=p.credit;
      for(const [text,href]of[[p.author,p.source],[p.license,p.licenseURL]].filter(([text,href])=>text&&href)){const a=document.createElement('a');a.textContent=text;a.href=href;a.target='_blank';a.rel='noopener noreferrer';credit.append(a);}
    }
    q('.atlas-directions').href=directionsURL(place);q('.atlas-start').hidden=place.kind!=='step';q('.atlas-start').textContent=place.available?'Découvrir cette étape':'À propos de cette étape';
    if(open){setPosition('detail',{focus:true});q('.sheet-content').scrollTop=0;}if(notify)onSelection(id);
  }
  for(const place of MAP_PLACES){
    const li=document.createElement('li'),button=document.createElement('button');button.type='button';button.dataset.place=place.id;button.setAttribute('aria-pressed','false');
    const badge=document.createElement('span');badge.className='atlas-list-number';badge.textContent=place.number;
    if(place.photo){const img=document.createElement('img');img.src=photoVariants(place.photo).thumbnail;img.alt='';img.width=48;img.height=48;img.loading='lazy';img.style.objectPosition=place.photo.position;badge.replaceChildren(img);}
    const copy=document.createElement('span');copy.className='atlas-list-copy';const title=document.createElement('strong'),sub=document.createElement('small');title.textContent=place.title;sub.textContent=place.available?'Étape 01 · Disponible':'Étape 02 · En préparation';copy.append(title,sub);button.append(badge,copy);button.insertAdjacentHTML('beforeend',icon('arrow'));button.addEventListener('click',()=>{origin=button;select(place.id);});li.append(button);q('.atlas-list').append(li);items.set(place.id,button);
    const option=new Option(place.title,place.id);q('#walkingStart').append(option);
  }
  q('#walkingStart').append(new Option('Coordonnées ou point sur le plan','custom'),new Option('Ma position autorisée','gps'));
  function applySearch(){const matches=new Set(filterMapPlaces(MAP_PLACES,q('#mapSearch').value).map(p=>p.id));for(const[id,item]of items){item.parentElement.hidden=!matches.has(id);const marker=markers.get(id);if(marker){if(matches.has(id)&&map&&!map.hasLayer(marker))marker.addTo(map);if(!matches.has(id)&&map?.hasLayer(marker))map.removeLayer(marker);}}
    q('#clearMapSearch').hidden=!q('#mapSearch').value;q('.atlas-empty').hidden=matches.size>0;q('#mapResults').textContent=matches.size+' lieu'+(matches.size>1?'x':'')+' dans le parcours';planner=false;setPosition('list');}
  q('#mapSearch').addEventListener('input',applySearch);q('.atlas-search').addEventListener('submit',e=>{e.preventDefault();[...items.values()].find(b=>!b.parentElement.hidden)?.focus();});
  q('#clearMapSearch').addEventListener('click',()=>{q('#mapSearch').value='';applySearch();q('#mapSearch').focus();});q('#resetMapFilters').addEventListener('click',()=>{q('#mapSearch').value='';applySearch();});
  for(const b of sheet.querySelectorAll('[data-position]'))b.addEventListener('click',()=>{if(b.dataset.position==='detail')planner=false;setPosition(b.dataset.position);});
  q('.sheet-close').addEventListener('click',()=>{setPosition('compact');q('.sheet-handle').focus();});
  q('.detail-close').addEventListener('click',closeDetail);q('.detail-back').addEventListener('click',closeDetail);
  q('.atlas-start').addEventListener('click',()=>selected?.available?onStep():onComing(selected.title));
  q('#routeStartButton').addEventListener('click',onStep);
  container.addEventListener('keydown',e=>{if(e.key==='Escape'&&pickMode){pickMode=false;q('#mapStatus').textContent='Choix du départ annulé.';planner=true;setPosition('detail');return;}if(e.key==='Escape'&&position!=='compact'){e.preventDefault();position==='detail'?closeDetail():setPosition('compact');}});
  const handle=q('.sheet-handle');handle.addEventListener('click',()=>{if(suppressClick){suppressClick=false;return;}setPosition(position==='compact'?'list':'compact');});
  handle.addEventListener('pointerdown',e=>{if(desktop.matches||e.button>0)return;suppressClick=false;drag={id:e.pointerId,y:e.clientY,delta:0,start:position};handle.setPointerCapture(e.pointerId);});
  handle.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;drag.delta=e.clientY-drag.y;if(Math.abs(drag.delta)>8){sheet.classList.add('is-dragging');sheet.style.setProperty('--drag-offset',Math.max(-120,Math.min(140,drag.delta))+'px');}});
  for(const event of ['pointerup','pointercancel'])handle.addEventListener(event,e=>{if(drag?.id!==e.pointerId)return;const d=drag;drag=null;suppressClick=Math.abs(d.delta)>8;const levels=['compact','list','detail'];setPosition(e.type==='pointercancel'?d.start:levels[Math.max(0,Math.min(2,levels.indexOf(d.start)+(d.delta<-35?1:d.delta>35?-1:0)))]);});
  handle.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','Home','End'].includes(e.key)){e.preventDefault();const a=['compact','list','detail'];setPosition(e.key==='Home'?'compact':e.key==='End'?'detail':a[Math.max(0,Math.min(2,a.indexOf(position)+(e.key==='ArrowUp'?1:-1)))]);}});
  function fit(){
    if(!map)return;
    const rect=map.getContainer().getBoundingClientRect();
    const guiding=container.classList.contains('is-guiding');
    const bottom=(guiding?q('#guidancePanel'):sheet).getBoundingClientRect();
    const top=guiding?q('#guidanceInstruction').getBoundingClientRect().bottom-rect.top:20;
    const side=desktop.matches && !guiding && position!=='compact';
    if (guiding && bottom.left > rect.left + rect.width * .5) {
      map.fitBounds(L.latLngBounds((route?.coordinates || MAP_PLACES.map(place=>place.coordinates)).map(latlng)),{
        paddingTopLeft:[24,top+12],paddingBottomRight:[rect.right-bottom.left+12,24],maxZoom:17,animate:false});
      return;
    }
    // Leave room for the endpoint symbols when a tall sheet is open.
    const bottomPad = side ? 65 : Math.min(rect.height - top - 68, Math.max(24, rect.bottom - bottom.top + 16));
    const bounds=route?L.latLngBounds(route.coordinates.map(latlng)):L.latLngBounds(MAP_PLACES.map(p=>latlng(p.coordinates)));map.fitBounds(bounds,{paddingTopLeft:[side?bottom.right-rect.left+20:36,top+20],paddingBottomRight:[48,bottomPad],maxZoom:17,animate:false});}
  function offlinePlan() {
    if (fallback || localPlanRequest) return;
    localPlanRequest = (async () => {
      const response = await fetch(new URL('../assets/maps/corte.json', import.meta.url));
      if (!response.ok) throw Error();
      const data = await response.json();
      const group = L.layerGroup([], {attribution:'<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a>'});
      for (const feature of data.features) {
        const tags = feature.tags, points = feature.coordinates.map(latlng);
        const base = {pane:'localBase', interactive:false};
        if (tags.building) L.polygon(points,{...base,color:'#c4beb0',weight:.6,fillColor:'#d8cfbf',fillOpacity:.85}).addTo(group);
        else if (tags.waterway) L.polyline(points,{...base,color:'#83acb6',weight:6}).addTo(group);
        else if (tags.highway) {
          const footpath = ['footway','steps','path'].includes(tags.highway);
          L.polyline(points,{...base,color:footpath?'#b9a489':'#fffdf7',weight:footpath?2:4,dashArray:footpath?'2 4':null}).addTo(group);
        }
      }
      fallback = group;
      if (tileErrors) { fallback.addTo(map); q('#baseMapStatus').textContent='Plan local de Corti affiché.'; }
    })().catch(() => { q('#baseMapStatus').textContent='Fond indisponible. La liste des lieux reste accessible.'; })
      .finally(() => { localPlanRequest = null; });
  }
  async function load(){if(map)return;if(loading)return loading;q('#mapStatus').textContent='Chargement de la carte…';q('#retryMap').hidden=true;
    loading=(async()=>{try{L=await loadLeaflet();map=L.map(q('.atlas-frame'),{zoomControl:false,attributionControl:true,zoomAnimation:!matchMedia('(prefers-reduced-motion: reduce)').matches,inertia:!matchMedia('(prefers-reduced-motion: reduce)').matches,zoomSnap:.5}).setView([42.302,9.152],15);
      map.attributionControl.setPrefix(false);
      map.createPane('localBase').style.zIndex='180';
      tileLayer=L.tileLayer(MAP_CONFIG.tilesURL,{maxZoom:19,attribution:MAP_CONFIG.tilesAttribution,crossOrigin:false}).addTo(map);
      tileLayer.on('tileerror',()=>{
        if (++tileErrors !== 1) return;
        q('#baseMapStatus').textContent='Fond en ligne indisponible. Chargement du plan local de Corti.';
        q('#baseMapStatus').hidden=false; q('#retryMap').hidden=false;
        if (fallback) { fallback.addTo(map); q('#baseMapStatus').textContent='Plan local de Corti affiché.'; } else offlinePlan();
      });
      tileLayer.on('load',()=>{
        if (tileErrors) return;
        if (fallback) map.removeLayer(fallback);
        q('#baseMapStatus').hidden=true; q('#retryMap').hidden=true;
      });
      for(const p of MAP_PLACES){
        const node=document.createElement('span');
        node.className='atlas-marker';
        const number=document.createElement('span');
        number.className='atlas-marker-number';
        number.textContent=p.number;
        if(p.photo){
          const image=document.createElement('img');
          image.alt='';
          image.style.objectPosition=p.photo.position;
          image.addEventListener('error',()=>{
            image.remove();
            node.classList.remove('is-photo');
          },{once:true});
          node.classList.add('is-photo');
          image.src=photoVariants(p.photo).thumbnail;
          node.append(image);
        }
        node.append(number);
        const m=L.marker(latlng(p.coordinates),{icon:L.divIcon({html:node,className:'leaflet-place-icon',iconSize:[48,48],iconAnchor:[24,24]}),keyboard:true,title:p.title,alt:p.title,autoPanOnFocus:false}).addTo(map);
        const el=m.getElement();el.id='map-stop-'+p.id;el.dataset.longitude=p.coordinates[0];el.dataset.latitude=p.coordinates[1];el.setAttribute('aria-label',p.number+' · '+p.title);el.setAttribute('aria-pressed',String(selected?.id===p.id));el.addEventListener('keydown',e=>{if(e.key===' '){e.preventDefault();select(p.id);}});
        m.on('click',()=>{origin=el;select(p.id);});markers.set(p.id,m);
      }
      map.on('click',e=>{if(pickMode){pickMode=false;q('#walkingStart').value='custom';q('#startLatitude').value=e.latlng.lat.toFixed(6);q('#startLongitude').value=e.latlng.lng.toFixed(6);q('#customStartFields').hidden=false;planner=true;setPosition('detail',{focus:true});q('#mapStatus').textContent='Départ choisi sur la carte.';}});
      loaded=true;if(route)drawRoute(route);fit();q('#mapStatus').textContent='';setPosition(position);
    }catch(error){q('#mapStatus').textContent=error.message;q('#retryMap').hidden=false;setPosition('list');}finally{loading=null;}})();return loading;
  }
  q('#map-in').addEventListener('click',()=>map?.zoomIn());q('#map-out').addEventListener('click',()=>map?.zoomOut());q('#map-reset').addEventListener('click',()=>{if(guidance.getState().wanted)q('#guidanceOverview').click();else fit();});
  q('#retryMap').addEventListener('click',()=>{if(map){tileErrors=0;tileLayer?.redraw();q('#retryMap').hidden=true;q('#baseMapStatus').textContent='Rechargement du fond…';}else load();});
  function clearRoute(){
    requestId++;router.cancel();route=null;
    if(routeLayer)map?.removeLayer(routeLayer);
    if(startLayer)map?.removeLayer(startLayer);
    routeLayer=null;startLayer=null;traveledLayer=null;remainingLayer=null;
    q('#walkingResult').hidden=true;q('#walkingProgress').hidden=true;
    q('#calculateWalking').disabled=false;q('#cancelWalkingRequest').hidden=true;
    status('Itinéraire effacé.');
  }
  function stopTracking(message='Suivi arrêté.'){guidance.stop(message);clearRoute();}
  let previewRequest = 0;
  async function showAuthorizedPosition() {
    const own = ++previewRequest;
    const initialCenter = map?.getCenter(), initialZoom = map?.getZoom();
    const positionModeChanged = () => position !== 'compact' || map.getZoom() !== initialZoom || !map.getCenter().equals(initialCenter);
    const current = () => own === previewRequest && active && !document.hidden && !guidance.getState().wanted;
    try {
      const permission = await navigator.permissions?.query({name:'geolocation'});
      if (permission?.state !== 'granted' || !current()) return;
      navigator.geolocation.getCurrentPosition(position => {
        if (!current()) return;
        const sample = updateLocation(position);
        if (sample.state !== 'ok' || !map || !initialCenter || route || positionModeChanged()) return;
        const rect = map.getContainer().getBoundingClientRect();
        const top = container.parentElement.querySelector('.map-city-picker')?.getBoundingClientRect().bottom || rect.top;
        const y = (top + sheet.getBoundingClientRect().top) / 2 - rect.top;
        const point = map.project(latlng(sample.coordinates)).subtract(L.point(0, y - rect.height / 2));
        map.panTo(map.unproject(point), {animate:false});
      }, () => {}, {enableHighAccuracy:true,maximumAge:10000,timeout:8000});
    } catch { /* Explicit location controls also work without the Permissions API. */ }
  }
  function updateLocation(position){
    const sample=guidance.preview(position);
    if(sample.state==='ok')lastLocation=sample;
    return sample;
  }
  function locate(){if(!navigator.geolocation)return Promise.reject(Error('La géolocalisation est indisponible. Choisissez un départ manuellement.'));return new Promise((resolve,reject)=>navigator.geolocation.getCurrentPosition(p=>{const sample=updateLocation(p);if(sample.state==='stale'||sample.state==='invalid'||sample.state==='imprecise'){reject(Error('Position ancienne ou trop imprécise. Attendez une mesure récente.'));return;}resolve(sample.coordinates);},e=>reject(Error(e.code===1?'Position refusée. Autorisez la localisation dans les autorisations de ce site et les réglages du navigateur sur votre téléphone, puis touchez à nouveau le bouton de localisation. Vous pouvez aussi choisir un départ manuel.':'Position indisponible. Choisissez un départ manuellement.')),{enableHighAccuracy:true,timeout:12000,maximumAge:15000}));}
  q('#map-locate').addEventListener('click',async()=>{q('#mapStatus').textContent='Recherche de votre position…';try{const p=await locate();map?.setView(latlng(p),17,{animate:false});q('#mapStatus').textContent='Votre position est affichée.';}catch(e){q('#mapStatus').textContent=e.message;}});
  function openPlanner(){if(!selected)select('iut',{open:false});planner=true;q('#walkingDestination').textContent='Arrivée · '+selected.title;q('#walkingStart').value=MAP_PLACES.find(p=>p.id!==selected.id&&p.kind==='step')?.id||'custom';q('#customStartFields').hidden=true;setPosition('detail',{focus:true});q('.sheet-content').scrollTop=0;}
  let nextPlace = null;
  function updateNext(completedIds) {
    const {destination,reason}=nextPhysicalStop(MAP_PLACES,completedIds);
    nextPlace=destination;
    q('#nextStopNotice').hidden=!!destination;
    q('#nextStopNotice').textContent=reason;
    if(destination) q('#guideNext').setAttribute('aria-label','Me guider vers '+destination.title);
    q('#guideNext').hidden=!destination;
  }
  updateNext([]);
  q('#guideNext').addEventListener('click',()=>{
    if(!nextPlace)return;
    requestId++;pickMode=false;
    select(nextPlace.id,{open:false,notify:false});
    guidance.startTo(nextPlace.id);
  });
  q('#manualWalking').addEventListener('click',openPlanner);
  q('#planWalking').addEventListener('click',()=>{if(!selected)return;requestId++;pickMode=false;guidance.startTo(selected.id);});
  q('#walkingBack').addEventListener('click',()=>{planner=false;setPosition('detail',{focus:true});});q('#closeWalking').addEventListener('click',closeDetail);
  q('#walkingStart').addEventListener('change',()=>q('#customStartFields').hidden=q('#walkingStart').value!=='custom');
  q('#pickStart').addEventListener('click',()=>{if(!map){status('Le plan est indisponible. Saisissez les coordonnées du départ.',true);q('#walkingStart').value='custom';q('#customStartFields').hidden=false;return;}pickMode=true;setPosition('compact');q('#mapStatus').textContent='Touchez le plan pour choisir votre départ, ou annulez avec Échap.';q('.atlas-frame').focus();});
  q('#useWalkingLocation').addEventListener('click',async()=>{status('Recherche de votre position…');try{await locate();q('#walkingStart').value='gps';q('#customStartFields').hidden=true;status('Position prête. Vous pouvez calculer le trajet.');}catch(e){status(e.message,true);}});
  async function calculate(event){event?.preventDefault();const id=++requestId;router.cancel();guidance.stop('');q('#walkingResult').hidden=true;q('#calculateWalking').disabled=true;q('#cancelWalkingRequest').hidden=false;status('Calcul du trajet piéton…');if(routeLayer)map?.removeLayer(routeLayer);if(startLayer)map?.removeLayer(startLayer);route=null;
    try{const mode=q('#walkingStart').value;let start;if(mode==='gps')start=lastLocation&&Date.now()-lastLocation.timestamp<15000?lastLocation.coordinates:await locate();else if(mode==='custom'){const a=q('#startLatitude').value,b=q('#startLongitude').value;if(!a.trim()||!b.trim())throw Error('Renseignez la latitude et la longitude du départ.');start=[Number(b),Number(a)];}else start=MAP_PLACES.find(p=>p.id===mode)?.coordinates;
      if(id!==requestId)return;
      const result=await router.calculate(start,selected.coordinates);if(id!==requestId)return;route={...result,destinationId:selected.id};
      drawRoute(result);fit();
      presentRoute(result);
      q('#walkingResult').hidden=false;status('Itinéraire prêt. Vous pouvez le consulter ou suivre votre position.');q('#walkingProgress').hidden=true;q('#walkingResult').scrollIntoView({block:'start',behavior:'instant'});
    }catch(e){if(id===requestId&&e.name!=='AbortError')status(e.message||'Le trajet ne peut pas être calculé. Réessayez.',true);}finally{if(id===requestId){q('#calculateWalking').disabled=false;q('#cancelWalkingRequest').hidden=true;}}}
  q('#walkingForm').addEventListener('submit',calculate);
  q('#cancelWalkingRequest').addEventListener('click',()=>{requestId++;router.cancel();q('#calculateWalking').disabled=false;q('#cancelWalkingRequest').hidden=true;status('Calcul annulé.');});
  q('#startGuidance').addEventListener('click',()=>guidance.startExisting());
  q('#stopGuidance').addEventListener('click',()=>stopTracking());
  q('#recalculateWalking').addEventListener('click',()=>q('#guidanceRecalculate').click());
  q('#clearWalking').addEventListener('click',()=>{guidance.stop('');clearRoute();});
  const observer=new ResizeObserver(()=>{if(active&&map){map.invalidateSize({pan:false});}});observer.observe(container);
  desktop.addEventListener('change',()=>{setPosition(position);if(active){map?.invalidateSize({pan:false});if(!guidance.getState().wanted)fit();}});
  setPosition('compact');
  return {updateNext,async activate(){active=true;await load();map?.invalidateSize({pan:false});guidance.activate();if(active&&!guidance.getState().wanted)showAuthorizedPosition();},deactivate(){active=false;previewRequest++;guidance.pause();requestId++;router.cancel();q('#calculateWalking').disabled=false;q('#cancelWalkingRequest').hidden=true;},select(id){if(guidance.getState().wanted)guidance.stop('');if(id===null){selected=null;planner=false;setPosition('compact');return;}q('#mapSearch').value='';applySearch();select(id,{notify:false});},plan(id){if(id&&select(id,{open:false,notify:false})===false)return;openPlanner();},getState:()=>({selected:selected?.id||null,position,route,tracking:guidance.getState().tracking,guidance:guidance.getState(),loaded})};
}
