/* Panel de administración general — Dub Edition
   Eventos (inscripciones + check-in) · Solicitudes club · Empresas · Pedidos · Ajustes */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const KEY_STORE = 'dubAdminKey';
  let key = localStorage.getItem(KEY_STORE) || localStorage.getItem('dubExpoKey') || '';

  /* ---------- Eventos registrados ---------- */
  const EVENTS = [{
    id: 'expo-aspar', name: 'Expo Dub Edition × Aspar Circuit', date: '2026-11-21', dateText: 'Sábado 21 de noviembre de 2026',
    place: 'Aspar Circuit · Guadassuar (Valencia)', base: '../eventos/expo-aspar-circuit/'
  }];

  /* ---------- Tipos de formulario ---------- */
  const TYPES = {
    club: {
      title: 'Solicitudes para el club', noun: 'solicitudes',
      head: (i) => ({ title: [i.nombre, i.apellidos].filter(Boolean).join(' '), sub: [i.marca, i.modelo, i.ano].filter(Boolean).join(' · '), tags: [i.tipo, i.kdd && 'KDD: ' + i.kdd, i.localidad] }),
      fields: [['Teléfono', 'telefono'], ['Email', 'email'], ['Instagram', 'instagram'], ['Edad', 'edad'], ['Localidad', 'localidad'], ['Coche', (i) => [i.marca, i.modelo, i.ano].filter(Boolean).join(' ')], ['Tipo de proyecto', 'tipo'], ['¿Ha venido a KDD?', 'kdd'], ['Cómo nos conoció', 'conocio'], ['Modificaciones', 'mods'], ['Qué aporta', 'aporta'], ['Origen', 'origen'], ['Recibida', (i) => fdate(i.fecha, true)]],
      filters: [['tipo', 'Tipo de proyecto'], ['kdd', '¿KDD?'], ['marca', 'Marca'], ['localidad', 'Localidad'], ['origen', 'Origen']],
      search: ['id', 'nombre', 'apellidos', 'email', 'telefono', 'instagram', 'marca', 'modelo', 'localidad', 'mods', 'notas']
    },
    empresas: {
      title: 'Empresas y colaboraciones', noun: 'propuestas',
      head: (i) => ({ title: i.empresa, sub: [i.representante, i.cargo].filter(Boolean).join(' · '), tags: [i.tipo, i.sector, i.presupuesto] }),
      fields: [['Persona de contacto', 'representante'], ['Cargo', 'cargo'], ['Teléfono', 'telefono'], ['Email', 'email'], ['Web', 'web'], ['Instagram', 'instagram'], ['Sector', 'sector'], ['Localidad', 'localidad'], ['Tipo de colaboración', 'tipo'], ['Aportación', 'presupuesto'], ['Mensaje', 'mensaje'], ['Origen', 'origen'], ['Recibida', (i) => fdate(i.fecha, true)]],
      filters: [['tipo', 'Tipo de colaboración'], ['sector', 'Sector'], ['origen', 'Origen']],
      search: ['id', 'empresa', 'representante', 'email', 'telefono', 'instagram', 'web', 'mensaje', 'notas']
    },
    pedidos: {
      title: 'Pedidos de la tienda', noun: 'pedidos',
      head: (i) => ({ title: i.nombre, sub: (String(i.productos || '').split('\n')[0] || '') + (String(i.productos || '').split('\n').length > 1 ? ' …' : ''), tags: [i.total && 'Total ' + i.total, i.pago, i.entrega] }),
      fields: [['Productos', 'productos'], ['Subtotal', 'subtotal'], ['Envío', 'envio'], ['Total', 'total'], ['Método de pago', 'pago'], ['Entrega', 'entrega'], ['Dirección', 'direccion'], ['Teléfono', 'telefono'], ['Email', 'email'], ['Instagram', 'instagram'], ['Comentarios', 'comentarios'], ['Origen', 'origen'], ['Fecha', (i) => fdate(i.fecha, true)]],
      filters: [['pago', 'Pago'], ['entrega', 'Entrega'], ['origen', 'Origen']],
      search: ['id', 'nombre', 'email', 'telefono', 'instagram', 'productos', 'direccion', 'notas']
    }
  };

  let crm = null;            // { types: {club:{states,items}, ...}, notify, sheetUrl }
  let caja = null;           // { items, entradas, salidas, saldo, tipos, metodos }
  const cajaUi = { tipo: 'all', mes: '', quien: '', q: '', form: null };
  const CATS = ['Cuotas socios', 'Inscripciones evento', 'Merch / ropa', 'Pegatinas', 'Patrocinio', 'Stand / colaboración', 'Material evento', 'Comida y bebida', 'Imprenta / diseño', 'Web / software', 'Premios', 'Gasolina / transporte', 'Otros'];
  const eur = (n) => (Number(n) || 0).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
  const evData = {};         // id -> { items, sheetUrl }
  const ui = { view: 'resumen', open: new Set(), f: {}, ev: { id: null, st: 'all', ci: 'all', q: '' } };
  Object.keys(TYPES).forEach((t) => (ui.f[t] = { st: 'all', q: '', sort: 'new' }));

  /* ---------- Utilidades ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fdate = (iso, long) => (iso ? new Date(iso).toLocaleString('es-ES', long ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short', year: '2-digit' }) : '');
  const thumb = (id, w = 400) => `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w${w}`;
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const phoneKey = (p) => String(p || '').replace(/\D/g, '').replace(/^34(?=\d{9}$)/, '');
  const waLink = (p) => { const d = phoneKey(p); return d ? 'https://wa.me/' + (d.length === 9 ? '34' + d : d) : ''; };
  const igUser = (s) => String(s || '').replace(/^@/, '').trim();
  const notice = (msg, type) => { const n = $('#notice'); n.textContent = msg || ''; n.className = 'notice' + (type ? ' ' + type : ''); };
  const stIdx = (t, st) => crm.types[t].states.indexOf(st);
  const api = (action, data) => window.dubApi(action, Object.assign({ key }, data || {}));

  /* ---------- Login ---------- */
  async function login(k) {
    const r = await window.dubApi('login', { key: k });
    if (r.role !== 'admin') throw new Error('Esta clave solo sirve para el check-in.');
    key = k;
    localStorage.setItem(KEY_STORE, k);
    $('#login').hidden = true;
    $('#app').hidden = false;
    $('#headerActions').hidden = false;
    await loadAll();
    route();
  }
  $('#login').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#loginMsg').textContent = 'Comprobando…';
    try { await login($('#key').value.trim()); $('#loginMsg').textContent = ''; }
    catch (err) { $('#loginMsg').textContent = err.message; }
  });
  $('#logout').addEventListener('click', () => { localStorage.removeItem(KEY_STORE); localStorage.removeItem('dubExpoKey'); location.hash = ''; location.reload(); });

  /* ---------- Carga ---------- */
  async function loadAll() {
    notice('Cargando datos…');
    try {
      const [c, cj] = await Promise.all([api('crmList'), api('cajaList').catch(() => null), ...EVENTS.map(loadEvent)]);
      crm = c;
      caja = cj;
      $('#sheetLink').href = c.sheetUrl;
      notice('');
      badges();
    } catch (err) { notice(err.message, 'error'); throw err; }
  }
  async function loadEvent(ev) {
    try { const r = await api('list'); evData[ev.id] = { items: r.items, sheetUrl: r.sheetUrl }; }
    catch (err) { evData[ev.id] = { items: [], error: err.message }; }
  }
  function badges() {
    Object.keys(TYPES).forEach((t) => {
      const n = crm.types[t].items.filter((i) => i.estado === crm.types[t].states[0]).length;
      $(`[data-badge="${t}"]`).textContent = n || '';
    });
  }

  /* ---------- Navegación ---------- */
  function route() {
    const h = location.hash.slice(1);
    ui.view = ['resumen', 'eventos', 'club', 'empresas', 'pedidos', 'caja', 'ajustes'].includes(h) ? h : 'resumen';
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.view === ui.view));
    render();
  }
  window.addEventListener('hashchange', route);
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) location.hash = b.dataset.view; });

  function render() {
    if (!crm) return;
    const v = $('#view');
    if (ui.view === 'resumen') v.innerHTML = viewResumen();
    else if (ui.view === 'eventos') v.innerHTML = viewEventos();
    else if (ui.view === 'ajustes') v.innerHTML = viewAjustes();
    else if (ui.view === 'caja') v.innerHTML = viewCaja();
    else v.innerHTML = viewList(ui.view);
  }

  /* ---------- Resumen ---------- */
  function viewResumen() {
    const t = crm.types;
    const nNew = (k) => t[k].items.filter((i) => i.estado === t[k].states[0]).length;
    const ev = EVENTS[0], ed = evData[ev.id] || { items: [] };
    const acc = ed.items.filter((i) => i.estado === 'Aceptado');
    const recent = Object.keys(TYPES).flatMap((k) => t[k].items.map((i) => ({ k, i }))).sort((a, b) => String(b.i.fecha).localeCompare(String(a.i.fecha))).slice(0, 10);
    const label = { club: '🚗 Club', empresas: '🤝 Empresa', pedidos: '🛒 Pedido' };
    return `<div class="adm-h"><div><h2>Resumen</h2><p>Todo lo que entra por la web de Dub Edition.</p></div><button class="p-btn" data-act="reload" type="button">↻ Actualizar</button></div>
      <div class="adm-grid">
        <a class="adm-tile ${nNew('club') ? 'hot' : ''}" href="#club"><b>${nNew('club')}</b><span>Solicitudes club nuevas</span><small>${t.club.items.length} en total · ${t.club.items.filter((i) => i.estado === 'Aceptado').length} aceptadas</small></a>
        <a class="adm-tile ${nNew('empresas') ? 'hot' : ''}" href="#empresas"><b>${nNew('empresas')}</b><span>Empresas nuevas</span><small>${t.empresas.items.length} propuestas en total</small></a>
        <a class="adm-tile ${nNew('pedidos') ? 'hot' : ''}" href="#pedidos"><b>${nNew('pedidos')}</b><span>Pedidos pendientes de pago</span><small>${t.pedidos.items.length} pedidos en total</small></a>
        ${caja ? `<a class="adm-tile" href="#caja"><b class="${caja.saldo < 0 ? 'neg' : 'pos'}">${eur(caja.saldo)}</b><span>Saldo de caja</span><small>${eur(caja.entradas)} entradas · ${eur(caja.salidas)} salidas</small></a>` : ''}
        <a class="adm-tile" href="#eventos"><b>${ed.items.length}</b><span>${esc(ev.name)}</span><small>${acc.length} aceptados · ${acc.filter((i) => i.checkin).length} check-in</small></a>
      </div>
      <h3 class="meta" style="letter-spacing:.14em;text-transform:uppercase;font-weight:800">Últimos formularios</h3>
      <div class="recent">${recent.map(({ k, i }) => `<a href="#${k}" data-goto="${k}|${esc(i.id)}"><span>${label[k]}</span><b>${esc(TYPES[k].head(i).title)}</b><span class="meta">${esc(TYPES[k].head(i).sub)}</span><small>${fdate(i.fecha)} · <span class="st s${stIdx(k, i.estado)}">${esc(i.estado)}</span></small></a>`).join('') || '<p class="empty">Todavía no hay formularios.</p>'}</div>`;
  }

  /* ---------- Listas (club / empresas / pedidos) ---------- */
  function dupMap(items) {
    const m = {};
    items.forEach((i) => [norm(i.email), phoneKey(i.telefono)].filter((x) => x && x.length > 4).forEach((k) => (m[k] = (m[k] || 0) + 1)));
    return (i) => Math.max(m[norm(i.email)] || 0, m[phoneKey(i.telefono)] || 0);
  }
  function filtered(t) {
    const T = TYPES[t], f = ui.f[t], q = norm(f.q);
    let list = crm.types[t].items.filter((i) => (f.st === 'all' || i.estado === f.st) &&
      T.filters.every(([k]) => !f[k] || norm(i[k]) === norm(f[k])) &&
      (!q || T.search.some((k) => norm(i[k]).includes(q))));
    list = list.slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) * (f.sort === 'old' ? 1 : -1));
    return list;
  }
  function viewList(t) {
    const T = TYPES[t], f = ui.f[t], all = crm.types[t].items, states = crm.types[t].states;
    const list = filtered(t);
    const dup = dupMap(all);
    const opts = (k) => [...new Set(all.map((i) => String(i[k] || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    return `<div class="adm-h"><div><h2>${T.title}</h2><p>${all.length} ${T.noun} · ${list.length} con los filtros actuales</p></div>
        <div class="toolbar" style="margin:0"><button class="p-btn" data-act="csv" data-type="${t}" type="button">⬇ Exportar CSV</button><button class="p-btn" data-act="reload" type="button">↻ Actualizar</button></div></div>
      <div class="toolbar">
        <div class="chips" data-chips="${t}">
          <button class="chip ${f.st === 'all' ? 'active' : ''}" data-st="all" type="button">Todas<span class="n">${all.length}</span></button>
          ${states.map((s) => `<button class="chip ${f.st === s ? 'active' : ''}" data-st="${esc(s)}" type="button">${esc(s)}<span class="n">${all.filter((i) => i.estado === s).length}</span></button>`).join('')}
        </div>
      </div>
      <div class="toolbar">
        ${T.filters.map(([k, label]) => { const o = opts(k); return o.length ? `<select data-filter="${t}|${k}"><option value="">${esc(label)}: todos</option>${o.map((v) => `<option ${norm(f[k]) === norm(v) ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>` : ''; }).join('')}
        <select data-sort="${t}"><option value="new" ${f.sort === 'new' ? 'selected' : ''}>Más recientes</option><option value="old" ${f.sort === 'old' ? 'selected' : ''}>Más antiguas</option></select>
        <input class="grow" type="search" data-q="${t}" value="${esc(f.q)}" placeholder="Buscar nombre, teléfono, Instagram, coche…">
      </div>
      <div class="rec-list">${list.map((i) => rec(t, i, dup(i))).join('') || '<p class="empty">No hay nada con estos filtros.</p>'}</div>`;
  }
  function rec(t, i, dups) {
    const T = TYPES[t], h = T.head(i), states = crm.types[t].states, s = stIdx(t, i.estado);
    const open = ui.open.has(t + i.id);
    const foto = (i.fotos || [])[0];
    const val = (f) => (typeof f === 'function' ? f(i) : i[f]);
    const link = (k, v) => {
      if (!v) return '';
      if (k === 'email') return `<a href="mailto:${esc(v)}">${esc(v)}</a>`;
      if (k === 'telefono') return `<a href="${waLink(v)}" target="_blank" rel="noopener">${esc(v)}</a>`;
      if (k === 'instagram') return `<a href="https://instagram.com/${encodeURIComponent(igUser(v))}" target="_blank" rel="noopener">@${esc(igUser(v))}</a>`;
      if (k === 'web') return `<a href="${esc(/^https?:/.test(v) ? v : 'https://' + v)}" target="_blank" rel="noopener">${esc(v)}</a>`;
      return esc(v);
    };
    return `<article class="rec st-${s} ${open ? 'open' : ''}" data-rec="${t}|${esc(i.id)}">
      <div class="rec-head" data-toggle>
        <div class="av" ${foto ? `style="background-image:url('${thumb(foto, 200)}')"` : ''}>${foto ? '' : esc(String(h.title || '?').charAt(0).toUpperCase())}</div>
        <div style="min-width:0">
          <h3>${esc(h.title)} <span class="meta">${esc(i.id)}</span></h3>
          <div class="sub">${esc(h.sub)}</div>
          <div>${h.tags.filter(Boolean).map((x) => `<span class="tag">${esc(x)}</span>`).join('')}${dups > 1 ? `<span class="tag warn">Repetido ×${dups}</span>` : ''}${i.notas ? '<span class="tag">📝 nota</span>' : ''}</div>
        </div>
        <div class="right"><span class="st s${s}">${esc(i.estado)}</span><span class="meta">${fdate(i.fecha)}</span></div>
      </div>
      <div class="rec-body">
        <dl class="kv">${T.fields.map(([label, f]) => { const v = val(f); return v ? `<dt>${esc(label)}</dt><dd>${typeof f === 'string' ? link(f, v) : esc(v)}</dd>` : ''; }).join('')}</dl>
        <div class="rec-side">
          ${(i.fotos || []).length ? `<div class="rec-photos">${i.fotos.map((p) => `<img src="${thumb(p, 300)}" data-full="${esc(p)}" alt="Foto" loading="lazy">`).join('')}</div>` : ''}
          <div class="contact">
            ${i.telefono ? `<a class="p-btn small green" href="${waLink(i.telefono)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
            ${i.instagram ? `<a class="p-btn small" href="https://instagram.com/${encodeURIComponent(igUser(i.instagram))}" target="_blank" rel="noopener">Instagram</a>` : ''}
            ${i.email ? `<a class="p-btn small" href="mailto:${esc(i.email)}">Email</a>` : ''}
          </div>
          <label class="meta">Estado<select data-estado>${states.map((x) => `<option ${x === i.estado ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
          <label class="meta">Notas internas<textarea data-notas placeholder="Llamado el…, le falta…, quedamos en…">${esc(i.notas)}</textarea></label>
          <div class="contact"><button class="p-btn small" data-resend type="button">✉️ Reenviar correos</button></div>
          <div class="contact"><button class="p-btn small white" data-save type="button">Guardar</button><button class="p-btn small red" data-del type="button">Borrar</button>${i.actualizado ? `<span class="meta">Editado ${fdate(i.actualizado, true)}</span>` : ''}</div>
        </div>
      </div>
    </article>`;
  }

  /* ---------- Eventos ---------- */
  function viewEventos() {
    const cards = EVENTS.map((ev) => {
      const d = evData[ev.id] || { items: [] };
      const acc = d.items.filter((i) => i.estado === 'Aceptado'), inn = acc.filter((i) => i.checkin).length;
      const pct = acc.length ? Math.round((inn / acc.length) * 100) : 0;
      return `<div class="ev-card"><div>
          <h3>${esc(ev.name)}</h3><p>${esc(ev.dateText)} · ${esc(ev.place)}</p>
          <p style="margin-top:8px"><b style="color:#fff">${d.items.length}</b> inscritos · <b style="color:#fff">${acc.length}</b> aceptados · <b style="color:#fff">${d.items.filter((i) => i.estado === 'Pendiente').length}</b> pendientes · <b style="color:#fff">${d.items.filter((i) => i.tandas === 'Sí' || i.tandas === 'Puede').length}</b> quieren tandas</p>
          <div class="bar"><span style="width:${pct}%"></span></div><p>Check-in: <b style="color:#fff">${inn}/${acc.length}</b> (${pct}%)</p>
          ${d.error ? `<p class="form-status is-error">${esc(d.error)}</p>` : ''}
        </div>
        <div class="ev-actions">
          <button class="p-btn white" data-ev="${ev.id}" type="button">Ver inscripciones</button>
          <a class="p-btn" href="${ev.base}admin/">Admisión</a>
          <a class="p-btn" href="${ev.base}checkin/">📷 Check-in</a>
          <a class="p-btn" href="${ev.base}votar/">🏆 Votación</a>
          <a class="p-btn" href="${ev.base}fotos/">📸 Fotos</a>
          <a class="p-btn" href="${ev.base}" target="_blank" rel="noopener">Web</a>
        </div></div>`;
    }).join('');
    return `<div class="adm-h"><div><h2>Eventos</h2><p>Inscripciones y check-in de cada evento.</p></div><button class="p-btn" data-act="reload" type="button">↻ Actualizar</button></div>${cards}${ui.ev.id ? evTable() : ''}`;
  }
  function evRows() {
    const d = evData[ui.ev.id] || { items: [] }, e = ui.ev, q = norm(e.q);
    return d.items.filter((i) => (e.st === 'all' || i.estado === e.st) &&
      (e.ci === 'all' || (e.ci === 'in' ? !!i.checkin : (i.estado === 'Aceptado' && !i.checkin))) &&
      (!q || norm([i.id, i.nombre, i.apellido, i.marca, i.modelo, i.matricula, i.instagram, i.email].join(' ')).includes(q)));
  }
  function evTable() {
    const ev = EVENTS.find((x) => x.id === ui.ev.id), e = ui.ev, rows = evRows();
    const chip = (grp, v, label) => `<button class="chip ${e[grp] === v ? 'active' : ''}" data-evf="${grp}|${v}" type="button">${label}</button>`;
    return `<div class="adm-h" id="evTable"><div><h2 style="font-size:30px">${esc(ev.name)}</h2><p>${rows.length} inscripciones con los filtros actuales</p></div>
        <div class="toolbar" style="margin:0"><button class="p-btn" data-act="evcsv" type="button">⬇ Exportar CSV</button></div></div>
      <div class="toolbar">
        <div class="chips">${chip('st', 'all', 'Todos')}${chip('st', 'Pendiente', 'Pendientes')}${chip('st', 'Aceptado', 'Aceptados')}${chip('st', 'Rechazado', 'Rechazados')}</div>
        <div class="chips">${chip('ci', 'all', 'Check-in: todos')}${chip('ci', 'in', '✓ Han llegado')}${chip('ci', 'out', 'Faltan por llegar')}</div>
        <input class="grow" type="search" data-evq value="${esc(e.q)}" placeholder="Buscar nombre, matrícula, coche…">
      </div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Nombre</th><th>Coche</th><th>Matrícula</th><th>Estado</th><th>Tandas</th><th>Check-in</th><th></th></tr></thead><tbody>
      ${rows.map((i) => `<tr data-evrow="${esc(i.id)}"><td>${esc(i.id)}</td><td><b>${esc(i.nombre)} ${esc(i.apellido)}</b><br><span class="meta">${i.instagram ? '@' + esc(igUser(i.instagram)) : ''}</span></td>
        <td>${esc(i.marca)} ${esc(i.modelo)}</td><td><span class="plate">${esc(i.matricula)}</span></td>
        <td><span class="st ${i.estado === 'Aceptado' ? 's2' : i.estado === 'Rechazado' ? 's3' : 's1'}">${esc(i.estado)}</span></td><td>${esc(i.tandas || '')}</td>
        <td><span class="ok-dot ${i.checkin ? 'on' : ''}"></span>${i.checkin ? new Date(i.checkin).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
        <td>${i.estado === 'Aceptado' ? `<button class="p-btn small ${i.checkin ? '' : 'green'}" data-ci="${i.checkin ? 'undo' : 'in'}" type="button">${i.checkin ? 'Deshacer' : 'Marcar llegada'}</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">Sin resultados.</td></tr>'}
      </tbody></table></div>`;
  }


  /* ---------- Caja ---------- */
  const monthKey = (iso) => String(iso || '').slice(0, 7);
  const monthName = (k) => { const [y, m] = k.split('-'); return new Date(+y, +m - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }); };
  function cajaRows() {
    const c = cajaUi, q = norm(c.q);
    return caja.items.filter((i) => (c.tipo === 'all' || i.tipo === c.tipo) && (!c.mes || monthKey(i.fecha) === c.mes) &&
      (!c.quien || i.quien === c.quien) && (!q || norm([i.id, i.concepto, i.categoria, i.quien, i.evento, i.notas, i.metodo].join(' ')).includes(q)));
  }
  function runningBalance() { // saldo después de cada movimiento (orden cronológico)
    const m = {}; let acc = 0;
    caja.items.slice().reverse().forEach((i) => { acc += i.tipo === 'Entrada' ? i.importe : -i.importe; m[i.id] = Math.round(acc * 100) / 100; });
    return m;
  }
  function cajaForm() {
    const f = cajaUi.form, people = [...new Set(caja.items.map((i) => i.quien).filter(Boolean))].sort();
    const evs = [...new Set(caja.items.map((i) => i.evento).filter(Boolean).concat(EVENTS.map((e) => e.name)))];
    const today = new Date().toISOString().slice(0, 10);
    return `<form class="form-card caja-form" id="cajaForm">
      <div class="caja-type">${caja.tipos.map((t) => `<label class="${t === 'Entrada' ? 'in' : 'out'}"><input type="radio" name="tipo" value="${t}" ${f.tipo === t ? 'checked' : ''}><span>${t === 'Entrada' ? '＋ Entrada' : '－ Salida'}</span></label>`).join('')}</div>
      <div class="form-grid">
        <label>Importe (€) *<input name="importe" type="number" step="0.01" min="0.01" inputmode="decimal" value="${f.importe || ''}" required placeholder="0,00"></label>
        <label>Fecha *<input name="fecha" type="date" value="${String(f.fecha || today).slice(0, 10)}" required></label>
        <label>Concepto *<input name="concepto" value="${esc(f.concepto || '')}" required placeholder="Ej.: Venta camisetas KDD, pago imprenta…"></label>
        <label>Quién ${f.tipo === 'Salida' ? 'paga / saca' : 'mete'} el dinero *<input name="quien" list="cajaPeople" value="${esc(f.quien || '')}" required placeholder="Nombre"></label>
        <label>Categoría<input name="categoria" list="cajaCats" value="${esc(f.categoria || '')}" placeholder="Elige o escribe"></label>
        <label>Método<select name="metodo">${['', ...caja.metodos].map((m) => `<option ${m === (f.metodo || '') ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
        <label>Evento (opcional)<input name="evento" list="cajaEvents" value="${esc(f.evento || '')}"></label>
      </div>
      <label>Notas<textarea name="notas" rows="2">${esc(f.notas || '')}</textarea></label>
      <datalist id="cajaPeople">${people.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
      <datalist id="cajaCats">${CATS.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
      <datalist id="cajaEvents">${evs.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
      <div class="contact"><button class="btn btn-primary" type="submit">${f.id ? 'GUARDAR CAMBIOS' : 'AÑADIR MOVIMIENTO'}</button><button class="p-btn" data-act="cajacancel" type="button">Cancelar</button></div>
    </form>`;
  }
  function viewCaja() {
    if (!caja) return `<div class="adm-h"><div><h2>Caja</h2><p>No se ha podido cargar la caja.</p></div><button class="p-btn" data-act="reload" type="button">↻ Actualizar</button></div>`;
    const rows = cajaRows(), bal = runningBalance(), c = cajaUi;
    const months = [...new Set(caja.items.map((i) => monthKey(i.fecha)))].sort().reverse();
    const people = [...new Set(caja.items.map((i) => i.quien).filter(Boolean))].sort();
    const per = {};
    caja.items.forEach((i) => { const p = per[i.quien] = per[i.quien] || { in: 0, out: 0, n: 0 }; i.tipo === 'Entrada' ? (p.in += i.importe) : (p.out += i.importe); p.n++; });
    const thisM = monthKey(new Date().toISOString()), mItems = caja.items.filter((i) => monthKey(i.fecha) === thisM);
    const mNet = mItems.reduce((s, i) => s + (i.tipo === 'Entrada' ? i.importe : -i.importe), 0);
    const fIn = rows.filter((i) => i.tipo === 'Entrada').reduce((s, i) => s + i.importe, 0), fOut = rows.filter((i) => i.tipo === 'Salida').reduce((s, i) => s + i.importe, 0);
    const chip = (v, l) => `<button class="chip ${c.tipo === v ? 'active' : ''}" data-cajatipo="${v}" type="button">${l}</button>`;
    return `<div class="adm-h"><div><h2>Caja</h2><p>Entradas y salidas de dinero del club, quién las ha hecho y el saldo actual.</p></div>
        <div class="toolbar" style="margin:0"><button class="p-btn green" data-act="cajanew" data-tipo="Entrada" type="button">＋ Entrada</button><button class="p-btn red" data-act="cajanew" data-tipo="Salida" type="button">－ Salida</button><button class="p-btn" data-act="cajacsv" type="button">⬇ CSV</button><button class="p-btn" data-act="reload" type="button">↻</button></div></div>
      <div class="adm-grid">
        <div class="adm-tile big"><b class="${caja.saldo < 0 ? 'neg' : 'pos'}">${eur(caja.saldo)}</b><span>Saldo actual</span><small>${caja.items.length} movimientos</small></div>
        <div class="adm-tile"><b class="pos">${eur(caja.entradas)}</b><span>Total entradas</span></div>
        <div class="adm-tile"><b class="neg">${eur(caja.salidas)}</b><span>Total salidas</span></div>
        <div class="adm-tile"><b class="${mNet < 0 ? 'neg' : 'pos'}">${eur(mNet)}</b><span>Balance ${monthName(thisM)}</span><small>${mItems.length} movimientos este mes</small></div>
      </div>
      ${c.form ? cajaForm() : ''}
      ${people.length ? `<h3 class="meta caja-h">Por persona</h3><div class="tbl-wrap" style="margin-bottom:22px"><table class="tbl caja-per"><thead><tr><th>Persona</th><th>Ha metido</th><th>Ha pagado / sacado</th><th>Neto</th><th>Movs.</th></tr></thead><tbody>
        ${Object.entries(per).sort((a, b) => (b[1].in - b[1].out) - (a[1].in - a[1].out)).map(([p, v]) => `<tr><td><b>${esc(p)}</b></td><td class="pos">${eur(v.in)}</td><td class="neg">${eur(v.out)}</td><td class="${v.in - v.out < 0 ? 'neg' : 'pos'}"><b>${eur(v.in - v.out)}</b></td><td>${v.n}</td></tr>`).join('')}
      </tbody></table></div>` : ''}
      <h3 class="meta caja-h">Movimientos</h3>
      <div class="toolbar">
        <div class="chips">${chip('all', 'Todos')}${chip('Entrada', 'Entradas')}${chip('Salida', 'Salidas')}</div>
        <select data-cajaf="mes"><option value="">Todos los meses</option>${months.map((m) => `<option value="${m}" ${c.mes === m ? 'selected' : ''}>${monthName(m)}</option>`).join('')}</select>
        <select data-cajaf="quien"><option value="">Todas las personas</option>${people.map((p) => `<option ${c.quien === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select>
        <input class="grow" type="search" data-cajaq value="${esc(c.q)}" placeholder="Buscar concepto, categoría, evento…">
      </div>
      <p class="meta">Filtro actual: <b class="pos">${eur(fIn)}</b> entradas · <b class="neg">${eur(fOut)}</b> salidas · neto <b>${eur(fIn - fOut)}</b></p>
      <div class="tbl-wrap"><table class="tbl caja-tbl"><thead><tr><th>Fecha</th><th>Concepto</th><th>Quién</th><th>Método</th><th style="text-align:right">Importe</th><th style="text-align:right">Saldo</th><th></th></tr></thead><tbody>
      ${rows.map((i) => `<tr data-mov="${esc(i.id)}"><td>${new Date(i.fecha).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: '2-digit' })}<br><span class="meta">${esc(i.id)}</span></td>
        <td><b>${esc(i.concepto)}</b><br><span class="meta">${[i.categoria, i.evento].filter(Boolean).map(esc).join(' · ')}${i.notas ? ' · 📝 ' + esc(i.notas) : ''}</span></td>
        <td>${esc(i.quien)}</td><td>${esc(i.metodo)}</td>
        <td style="text-align:right" class="${i.tipo === 'Entrada' ? 'pos' : 'neg'}"><b>${i.tipo === 'Entrada' ? '+' : '−'}${eur(i.importe)}</b></td>
        <td style="text-align:right" class="meta">${eur(bal[i.id])}</td>
        <td style="white-space:nowrap"><button class="p-btn small" data-movedit type="button">Editar</button> <button class="p-btn small red" data-movdel type="button">✕</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">Todavía no hay movimientos. Pulsa “＋ Entrada” para añadir el primero.</td></tr>'}
      </tbody></table></div>`;
  }

  /* ---------- Ajustes ---------- */
  function viewAjustes() {
    const n = crm.notify || {};
    const box = (t, label, help) => `<label>${label}<textarea data-notify="${t}" placeholder="correo1@..., correo2@...">${esc((n[t] || []).join(', '))}</textarea><span class="meta">${help}</span></label>`;
    return `<div class="adm-h"><div><h2>Ajustes</h2><p>Quién recibe un correo cada vez que alguien rellena un formulario de la web.</p></div></div>
      <div class="settings"><form class="form-card" id="notifyForm">
        <h3 style="margin:0">Avisos a administradores</h3>
        <p class="meta" style="margin:0">Separa varios correos con comas. El aviso lleva todos los datos del formulario y, si respondes a ese correo, le contestas directamente a la persona. Los correos salen desde ${esc(crm.from || 'info@dubedition.es')}.</p>
        ${box('club', 'Solicitudes para el club', 'Formulario “Formar parte del club” de /unete/')}
        ${box('empresas', 'Empresas / colaboraciones', 'Formulario “Empresa / colaboración” de /unete/')}
        ${box('pedidos', 'Pedidos de la tienda', 'Para cuando la tienda online esté activa')}
        <button class="btn btn-primary" type="submit">GUARDAR AJUSTES</button>
      </form>
      <div class="form-card">
        <h3 style="margin:0">Comprobar el envío de correos</h3>
        <p class="meta" style="margin:0">Manda un correo de prueba a los administradores desde ${esc(crm.from || 'info@dubedition.es')}. Si no llega, o llega un rebote de “Mail Delivery Subsystem” a la cuenta que envía, hay que revisar la contraseña de info@dubedition.es en Gmail → Configuración → Cuentas → Enviar como.</p>
        <button class="p-btn white" data-act="testmail" type="button">✉️ Enviar correo de prueba</button>
      </div></div>`;
  }

  /* ---------- Eventos de la interfaz ---------- */
  const view = $('#view');
  view.addEventListener('click', async (e) => {
    const el = e.target;
    if (el.closest('[data-act="reload"]')) { await loadAll(); render(); return; }
    const cn = el.closest('[data-act="cajanew"]');
    if (cn) { cajaUi.form = { tipo: cn.dataset.tipo }; render(); $('#cajaForm [name=importe]')?.focus(); return; }
    if (el.closest('[data-act="cajacancel"]')) { cajaUi.form = null; render(); return; }
    if (el.closest('[data-act="cajacsv"]')) {
      const keys = ['id', 'fecha', 'tipo', 'concepto', 'categoria', 'importe', 'quien', 'metodo', 'evento', 'notas'];
      downloadCsv(`dub-caja-${new Date().toISOString().slice(0, 10)}.csv`, keys, cajaRows().map((i) => keys.map((k) => k === 'importe' ? String(i.importe).replace('.', ',') : k === 'fecha' ? i.fecha.slice(0, 10) : i[k])));
      return;
    }
    const ct = el.closest('[data-cajatipo]');
    if (ct) { cajaUi.tipo = ct.dataset.cajatipo; render(); return; }
    const mv = el.closest('[data-mov]');
    if (mv && el.closest('[data-movedit]')) { cajaUi.form = Object.assign({}, caja.items.find((x) => x.id === mv.dataset.mov)); render(); $('#cajaForm')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (mv && el.closest('[data-movdel]')) {
      const it = caja.items.find((x) => x.id === mv.dataset.mov);
      if (!confirm(`¿Borrar el movimiento ${it.id} (${it.tipo} de ${eur(it.importe)} · ${it.concepto})? No se puede deshacer.`)) return;
      try { caja = await api('cajaDelete', { id: it.id }); notice(`${it.id} borrado.`, 'ok'); render(); } catch (err) { notice(err.message, 'error'); }
      return;
    }
    const csvBtn = el.closest('[data-act="csv"]');
    if (csvBtn) { exportCsv(csvBtn.dataset.type); return; }
    if (el.closest('[data-act="evcsv"]')) { exportEvCsv(); return; }
    if (el.closest('[data-act="testmail"]')) {
      try { const r = await api('crmTestMail'); notice('Prueba enviada a: ' + r.to.join(', ') + '. ' + r.note, 'ok'); }
      catch (err) { notice(err.message, 'error'); }
      return;
    }
    const go = el.closest('[data-goto]');
    if (go) { const [t, id] = go.dataset.goto.split('|'); ui.open.add(t + id); return; }

    const chip = el.closest('[data-chips] .chip');
    if (chip) { ui.f[chip.parentElement.dataset.chips].st = chip.dataset.st; render(); return; }

    const evb = el.closest('[data-ev]');
    if (evb) { ui.ev.id = evb.dataset.ev; render(); $('#evTable')?.scrollIntoView({ behavior: 'smooth' }); return; }
    const evf = el.closest('[data-evf]');
    if (evf) { const [g, v] = evf.dataset.evf.split('|'); ui.ev[g] = v; render(); $('#evTable')?.scrollIntoView(); return; }
    const ci = el.closest('[data-ci]');
    if (ci) {
      const id = ci.closest('[data-evrow]').dataset.evrow, undo = ci.dataset.ci === 'undo';
      if (undo && !confirm('¿Deshacer el check-in de ' + id + '?')) return;
      ci.disabled = true;
      try {
        const r = await api('checkin', { id, undo });
        const it = evData[ui.ev.id].items.find((x) => x.id === id);
        if (r.result === 'ok' || r.result === 'undone' || r.result === 'already') it.checkin = r.person && r.person.checkin || (undo ? '' : it.checkin);
        notice(r.message || (undo ? 'Check-in deshecho.' : 'Llegada registrada: ' + id), r.result === 'invalid' || r.result === 'not_accepted' ? 'error' : 'ok');
        render();
      } catch (err) { notice(err.message, 'error'); ci.disabled = false; }
      return;
    }

    const recEl = el.closest('[data-rec]');
    if (!recEl) return;
    const [t, id] = recEl.dataset.rec.split('|');
    const item = crm.types[t].items.find((x) => x.id === id);
    if (el.dataset.full) { const lb = $('#lightbox'); lb.querySelector('img').src = thumb(el.dataset.full, 1600); lb.hidden = false; return; }
    if (el.closest('[data-toggle]')) { const k = t + id; ui.open.has(k) ? ui.open.delete(k) : ui.open.add(k); recEl.classList.toggle('open'); return; }
    if (el.closest('[data-save]')) {
      const estado = recEl.querySelector('[data-estado]').value, notas = recEl.querySelector('[data-notas]').value;
      el.disabled = true;
      try {
        await api('crmUpdate', { type: t, id, estado, notas });
        Object.assign(item, { estado, notas, actualizado: new Date().toISOString() });
        notice(`${id} guardado (${estado}).`, 'ok'); badges(); render();
      } catch (err) { notice(err.message, 'error'); el.disabled = false; }
      return;
    }
    if (el.closest('[data-resend]')) {
      const who = prompt('¿Qué correos reenvío para ' + id + '?\n1 = aviso a administradores\n2 = confirmación a ' + (item.email || 'la persona') + '\n3 = los dos', '3');
      if (!who) return;
      try {
        const r = await api('crmResend', { type: t, id, who: who.trim() === '1' ? 'admins' : who.trim() === '2' ? 'cliente' : 'todos' });
        notice('Correos reenviados a: ' + r.sent.join(', '), 'ok');
      } catch (err) { notice(err.message, 'error'); }
      return;
    }
    if (el.closest('[data-del]')) {
      if (!confirm(`¿Borrar ${id} definitivamente? Se elimina también de la hoja de cálculo y no se puede deshacer.`)) return;
      try {
        await api('crmDelete', { type: t, id });
        crm.types[t].items = crm.types[t].items.filter((x) => x.id !== id);
        notice(`${id} borrado.`, 'ok'); badges(); render();
      } catch (err) { notice(err.message, 'error'); }
    }
  });
  view.addEventListener('change', async (e) => {
    const el = e.target;
    if (el.dataset.filter) { const [t, k] = el.dataset.filter.split('|'); ui.f[t][k] = el.value; render(); }
    if (el.dataset.sort) { ui.f[el.dataset.sort].sort = el.value; render(); }
    if (el.dataset.cajaf) { cajaUi[el.dataset.cajaf] = el.value; render(); }
    if (el.name === 'tipo' && el.closest('#cajaForm')) { // conservar lo escrito al cambiar Entrada/Salida
      const fd = Object.fromEntries(new FormData(el.form).entries());
      cajaUi.form = Object.assign(cajaUi.form, fd); render();
    }
    if (el.matches('[data-estado]')) { // guardado rápido al cambiar el estado
      const recEl = el.closest('[data-rec]'); recEl.querySelector('[data-save]').click();
    }
  });
  let qTimer;
  view.addEventListener('input', (e) => {
    const el = e.target;
    if (!el.dataset.q && !el.hasAttribute('data-evq') && !el.hasAttribute('data-cajaq')) return;
    clearTimeout(qTimer);
    qTimer = setTimeout(() => {
      if (el.dataset.q) ui.f[el.dataset.q].q = el.value; else if (el.hasAttribute('data-cajaq')) cajaUi.q = el.value; else ui.ev.q = el.value;
      const pos = el.selectionStart; render();
      const again = el.dataset.q ? $(`[data-q="${el.dataset.q}"]`) : el.hasAttribute('data-cajaq') ? $('[data-cajaq]') : $('[data-evq]');
      if (again) { again.focus(); again.setSelectionRange(pos, pos); }
    }, 200);
  });
  view.addEventListener('submit', async (e) => {
    if (e.target.id === 'cajaForm') {
      e.preventDefault();
      const mov = Object.fromEntries(new FormData(e.target).entries());
      if (cajaUi.form.id) mov.id = cajaUi.form.id;
      const btn = e.target.querySelector('button[type=submit]');
      btn.disabled = true;
      try {
        caja = await api('cajaSave', { mov });
        notice(`${mov.tipo} de ${eur(mov.importe)} guardada · saldo actual ${eur(caja.saldo)}`, 'ok');
        cajaUi.form = null; render();
      } catch (err) { notice(err.message, 'error'); btn.disabled = false; }
      return;
    }
    if (e.target.id !== 'notifyForm') return;
    e.preventDefault();
    const set = {};
    e.target.querySelectorAll('[data-notify]').forEach((t) => (set[t.dataset.notify] = t.value));
    try { const r = await api('crmSettings', { set }); crm.notify = r.notify; notice('Ajustes guardados.', 'ok'); render(); }
    catch (err) { notice(err.message, 'error'); }
  });
  const lb = $('#lightbox');
  lb.addEventListener('click', () => (lb.hidden = true));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') lb.hidden = true; });

  /* ---------- CSV ---------- */
  function downloadCsv(name, head, rows) {
    const cell = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const csv = '﻿' + [head, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = name; a.click();
  }
  function exportCsv(t) {
    const list = filtered(t);
    const keys = Object.keys(list[0] || crm.types[t].items[0] || {}).filter((k) => k !== 'fotos');
    downloadCsv(`dub-${t}-${new Date().toISOString().slice(0, 10)}.csv`, keys, list.map((i) => keys.map((k) => i[k])));
  }
  function exportEvCsv() {
    const keys = ['id', 'estado', 'nombre', 'apellido', 'email', 'instagram', 'marca', 'modelo', 'matricula', 'tandas', 'checkin', 'fecha'];
    downloadCsv(`dub-evento-${ui.ev.id}.csv`, keys, evRows().map((i) => keys.map((k) => i[k])));
  }

  /* ---------- Arranque ---------- */
  if (key) login(key).catch(() => { localStorage.removeItem(KEY_STORE); key = ''; });
})();
