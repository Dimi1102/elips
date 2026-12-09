// Titik masuk serverless Vercel (Node Function).
// Seluruh request diteruskan ke aplikasi Express di ../server.js,
// jadi routing/API/static tetap sama seperti saat dijalankan lokal.
module.exports = require('../server.js');
