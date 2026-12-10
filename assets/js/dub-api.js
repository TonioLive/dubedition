/* API de Dub Edition (Google Apps Script). POST text/plain para evitar preflight CORS. */
window.DUB_API_URL = 'https://script.google.com/macros/s/AKfycbzcwRJWGWAsF1e0ZpiTdEebcCoSte0hthlhgpc9bsRCiVnLNpvfOwhhKQ3bgtll_JnsPA/exec';
window.dubApi = window.dubApi || async function (action, data) {
  const res = await fetch(window.DUB_API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ action }, data || {}))
  });
  if (!res.ok) throw new Error('Error de conexión (' + res.status + ').');
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || 'Error desconocido.');
  return json;
};

/* Comprime una foto del móvil a JPEG ≤1600 px (dataURL) */
window.dubCompressPhoto = function (file, max = 1600) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * s);
      c.height = Math.round(img.naturalHeight * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se puede leer ' + file.name)); };
    img.src = url;
  });
};
