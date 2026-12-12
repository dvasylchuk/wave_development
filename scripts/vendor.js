// Copy browser libraries from node_modules into public/vendor (served from our own origin, no CDN).
const fs = require('fs');
const path = require('path');
const out = path.join(__dirname, '..', 'public', 'vendor');
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(require.resolve('jsqr/dist/jsQR.js'), path.join(out, 'jsQR.js'));
console.log('vendor: jsQR.js');
