/* Formularios de /unete/ → API Dub Edition (avisa a los administradores y guarda en el panel) */
(() => {
  // Abrir la pestaña de empresa con /unete/#empresa
  const openTab = (id) => document.querySelector(`.tab-btn[data-tab="${id}"]`)?.click();
  if (location.hash === '#empresa' || location.hash === '#club') openTab(location.hash.slice(1));

  document.querySelectorAll('form.join-form').forEach((form) => {
    const status = form.querySelector('.form-status');
    const submit = form.querySelector('button[type=submit]');
    const label = submit.textContent;
    const setStatus = (msg, type) => { status.textContent = msg || ''; status.className = 'form-status' + (type ? ' is-' + type : ''); };

    /* Fotos (solo club) */
    const MAX = 3;
    const photos = [];
    const drop = form.querySelector('[data-drop]');
    if (drop) {
      const input = drop.querySelector('input');
      const previews = form.querySelector('[data-previews]');
      const render = () => {
        previews.innerHTML = '';
        photos.forEach((p, i) => {
          const fig = document.createElement('figure');
          fig.innerHTML = `<img src="${p.data}" alt="Foto ${i + 1}"><button type="button" aria-label="Quitar foto ${i + 1}">✕</button>`;
          fig.querySelector('button').addEventListener('click', () => { photos.splice(i, 1); render(); });
          previews.appendChild(fig);
        });
        drop.querySelector('.photo-count').textContent = photos.length ? `${photos.length}/${MAX} fotos` : `Hasta ${MAX} fotos · JPG, PNG o HEIC`;
        drop.classList.toggle('is-full', photos.length >= MAX);
      };
      const add = async (files) => {
        const list = Array.from(files).filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name)).slice(0, MAX - photos.length);
        drop.classList.add('is-loading');
        for (const f of list) {
          try { photos.push({ name: f.name, data: await window.dubCompressPhoto(f) }); }
          catch (err) { setStatus(err.message + '. Prueba con JPG o PNG.', 'error'); }
        }
        drop.classList.remove('is-loading');
        render();
      };
      input.addEventListener('change', () => { add(input.files); input.value = ''; });
      ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-drag'); }));
      ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('is-drag'); }));
      drop.addEventListener('drop', (e) => add(e.dataTransfer.files));
      render();
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      setStatus('');
      if (!form.reportValidity()) return;
      const fd = new FormData(form);
      const payload = Object.fromEntries(fd.entries());
      payload.privacidad = fd.get('privacidad') === 'on';
      if (photos.length) payload.photos = photos;
      submit.disabled = true;
      submit.textContent = 'ENVIANDO…';
      setStatus(photos.length ? 'Enviando tu solicitud y las fotos…' : 'Enviando…', 'info');
      try {
        await window.dubApi(form.dataset.action, payload);
        const ok = document.querySelector(`[data-success="${form.id}"]`);
        ok.querySelector('[data-email]').textContent = payload.email;
        form.hidden = true;
        ok.hidden = false;
        ok.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (window.gtag) window.gtag('event', form.dataset.action === 'joinClub' ? 'solicitud_club' : 'propuesta_empresa', { tipo: payload.tipo || '' });
      } catch (err) {
        setStatus(err.message, 'error');
        submit.disabled = false;
        submit.textContent = label;
      }
    });
  });
})();
