// Copy browser libraries from node_modules into public/vendor (served from our own origin, no CDN).
const fs = require('fs');
const path = require('path');
const out = path.join(__dirname, '..', 'public', 'vendor');
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(require.resolve('jsqr/dist/jsQR.js'), path.join(out, 'jsQR.js'));
// Leaflet for the zoomable venue map (loaded only when a visitor opens it).
fs.copyFileSync(require.resolve('leaflet/dist/leaflet.js'), path.join(out, 'leaflet.js'));
fs.copyFileSync(require.resolve('leaflet/dist/leaflet.css'), path.join(out, 'leaflet.css'));
console.log('vendor: jsQR.js, leaflet.js, leaflet.css');
