// Public browser configuration. Never put a service_role/secret key here.
export const ACCOUNT_CONFIG = Object.freeze({
  supabaseUrl: '',
  publishableKey: ''
});


// Public services only. No key or secret is needed by the static application.
// Documentation and limits: docs/cartographie.md
export const MAP_CONFIG = Object.freeze({
  tilesURL: 'https://data.geopf.fr/wmts?SERVICE=WMTS&VERSION=1.0.0&REQUEST=GetTile&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&FORMAT=image/png&TILEMATRIXSET=PM_0_19&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
  tilesAttribution: '<a href="https://geoservices.ign.fr/planign" target="_blank" rel="noopener noreferrer">© IGN</a>',
  routingURL: 'https://data.geopf.fr/navigation/itineraire',
  routingResource: 'bdtopo-valhalla'
});
