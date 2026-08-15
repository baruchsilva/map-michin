(() => {
'use strict';

const MK = 26;          // diámetro del marcador en px CSS
const MAX = 10;         // zoom máximo relativo al ajuste
const $ = id => document.getElementById(id);
const canvas = $('canvas'), plane = $('plane'), img = $('plano'), mkLayer = $('markers');

let D, cats = {}, nivs = {}, lvl, kFit = 1, kMin = 1;
let k = 1, tx = 0, ty = 0;
let sel = null, filter = null, nodes = new Map();

const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

if (window.MAPA) {
  D = window.MAPA; init();
} else {
  fetch('mapa.json').then(r => r.json()).then(d => { D = d; init(); })
    .catch(() => { document.body.innerHTML =
      '<p class="empty">No se pudieron cargar los datos. Verifica que datos.js esté en la carpeta.</p>'; });
}

function init() {
  D.categorias.forEach(c => cats[c.id] = c);
  D.niveles.forEach(n => {
    nivs[n.id] = n;
    const ps = D.pois.filter(p => p.nivel === n.id);
    let dmin = Infinity;
    for (let i = 0; i < ps.length; i++)
      for (let j = i + 1; j < ps.length; j++) {
        const dx = (ps[i].x - ps[j].x) * n.ancho, dy = (ps[i].y - ps[j].y) * n.alto;
        const d2 = dx * dx + dy * dy;
        if (d2 < dmin) dmin = d2;
      }
    n._thr = MK / Math.sqrt(dmin);
    const pre = new Image(); pre.src = n.asset;   // precarga
  });

  $('levels').innerHTML = D.niveles.slice().reverse().map(n =>
    `<button data-l="${n.id}" aria-current="false"><b>${n.id.toUpperCase()}</b>${n.nombre}</button>`).join('');
  $('levels').querySelectorAll('button').forEach(b =>
    b.onclick = () => { closeSheet(); setLevel(b.dataset.l); });

  bindGestures();
  bindSearch();
  $('zIn').onclick = () => zoomBy(1.6);
  $('zOut').onclick = () => zoomBy(1 / 1.6);
  $('zFit').onclick = () => { fit(); apply(); };
  $('sheetClose').onclick = closeSheet;
  addEventListener('keydown', e => { if (e.key === 'Escape') { closeSheet(); closeSearch(); } });
  addEventListener('resize', () => { const r = k / kFit; fit(); k = kFit * r; clampPan(); apply(); });

  const deep = new URLSearchParams(location.search).get('poi');
  const p0 = D.pois.find(p => p.id === deep);
  setLevel(p0 ? p0.nivel : D.niveles[0].id, () => { if (p0) focus(p0); });
}

function setLevel(id, done) {
  lvl = id;
  const n = nivs[lvl];
  filter = null;
  $('levels').querySelectorAll('button').forEach(b =>
    b.setAttribute('aria-current', String(b.dataset.l === lvl)));
  plane.style.width = n.ancho + 'px';
  plane.style.height = n.alto + 'px';
  img.alt = `Plano de ${n.nombre}`;
  img.onload = () => { fit(); apply(); done && done(); };
  img.src = n.asset;
  buildChips(); buildMarkers(); context(); title();
  if (img.complete) { fit(); apply(); done && done(); }
}

function title(p) {
  const base = 'Acuario Michin CDMX';
  document.title = p ? `${p.nombre} · ${nivs[p.nivel].nombre} · ${base}`
                     : `${nivs[lvl].nombre} · Mapa · ${base}`;
}

/* ---------- etiqueta de contexto ---------- */
function context() {
  const total = D.pois.filter(p => p.nivel === lvl && (!filter || p.categoria === filter)).length;
  let h = `<b>${nivs[lvl].nombre}</b><span class="sep"></span>`;
  if (filter) {
    const c = cats[filter];
    h += `<span class="tag" style="background:${c.color};color:${c.colorTexto}">${c.nombre} · ${total}</span>
          <button class="clear" id="ctxClear" aria-label="Quitar filtro de categoría">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
  } else {
    h += `<span class="tag plain">${total} actividades</span>`;
  }
  $('ctx').innerHTML = h;
  const b = $('ctxClear');
  if (b) b.onclick = () => setFilter(null);
}

function setFilter(c) {
  filter = c;
  $('chips').querySelectorAll('.chip').forEach(x =>
    x.setAttribute('aria-pressed', String(x.dataset.c === filter)));
  context(); paint();
}

function buildChips() {
  const cs = D.categorias.filter(c => c.nivel === lvl);
  $('chips').innerHTML = cs.map(c =>
    `<button class="chip" data-c="${c.id}" aria-pressed="false"
       style="--cc:${c.color};--ct:${c.colorTexto}">
       <span class="dot"></span>
       <svg class="ck" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>
       ${c.nombre}
     </button>`).join('');
  $('chips').querySelectorAll('.chip').forEach(b =>
    b.onclick = () => setFilter(filter === b.dataset.c ? null : b.dataset.c));
}

function buildMarkers() {
  mkLayer.innerHTML = ''; nodes.clear();
  const n = nivs[lvl];
  D.pois.filter(p => p.nivel === lvl).forEach(p => {
    const c = cats[p.categoria];
    const b = document.createElement('button');
    b.className = 'mk';
    b.dataset.id = p.id;
    b.style.cssText = `left:${p.x * 100}%;top:${p.y * 100}%;background:${c.color};color:${c.colorTexto}`;
    b.textContent = p.numero;
    b.setAttribute('aria-label', `${p.nombre}. ${c.nombre}, ${n.nombre}`);
    b.onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(p, true); }
    };
    mkLayer.appendChild(b);
    nodes.set(p.id, b);
  });
  paint();
}

/* ---------- jerarquía de énfasis ----------
   seleccionada 100% · resto del piso 30% · fuera de categoría 15%           */
function paint() {
  const dense = k < nivs[lvl]._thr;
  nodes.forEach((el, id) => {
    const p = D.pois.find(q => q.id === id);
    const out = !!filter && p.categoria !== filter;
    el.classList.toggle('dot', dense);
    el.classList.toggle('mute', out);
    el.classList.toggle('dim', !out && !!sel && sel !== id);
    el.classList.toggle('sel', sel === id);
    el.tabIndex = dense || out ? -1 : 0;
    el.setAttribute('aria-hidden', String(dense));
  });
  $('zoomhint').classList.toggle('on', dense);
}

function fit() {
  const n = nivs[lvl], r = canvas.getBoundingClientRect();
  kFit = Math.min(r.width / n.ancho, r.height / n.alto);
  kMin = kFit * 0.9;
  k = kFit;
  tx = (r.width - n.ancho * k) / 2;
  ty = (r.height - n.alto * k) / 2;
}

function clampPan() {
  const n = nivs[lvl], r = canvas.getBoundingClientRect();
  const w = n.ancho * k, h = n.alto * k, m = 40;
  tx = w <= r.width ? (r.width - w) / 2 : Math.min(m, Math.max(r.width - w - m, tx));
  ty = h <= r.height ? (r.height - h) / 2 : Math.min(m, Math.max(r.height - h - m, ty));
}

function apply() {
  plane.style.transform = `translate3d(${tx}px,${ty}px,0) scale(${k})`;
  plane.style.setProperty('--inv', 1 / k);
  paint();
}

function zoomAt(nk, sx, sy) {
  nk = Math.max(kMin, Math.min(kFit * MAX, nk));
  tx = sx - (sx - tx) * (nk / k);
  ty = sy - (sy - ty) * (nk / k);
  k = nk; clampPan(); apply();
}
function zoomBy(f) {
  const r = canvas.getBoundingClientRect();
  zoomAt(k * f, r.width / 2, r.height / 2);
}

function bindGestures() {
  const pts = new Map();
  let start = null, moved = false, hit = null;

  const local = e => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const pinch = () => {
    const [a, b] = [...pts.values()];
    return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
  };

  canvas.addEventListener('pointerdown', e => {
    if (e.target.closest('.zoomctl, .ctx')) return;
    if (!pts.size) hit = e.target.closest('.mk');
    pts.set(e.pointerId, local(e));
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('grabbing');
    moved = false;
    start = pts.size === 2 ? { ...pinch(), k, tx, ty } : { p: local(e), tx, ty };
  });

  canvas.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, local(e));
    if (pts.size === 2) {
      const now = pinch();
      if (!start || start.d === undefined) { start = { ...now, k, tx, ty }; return; }
      const nk = Math.max(kMin, Math.min(kFit * MAX, start.k * (now.d / start.d)));
      tx = now.x - (start.x - start.tx) * (nk / start.k);
      ty = now.y - (start.y - start.ty) * (nk / start.k);
      k = nk; moved = true; clampPan(); apply();
    } else if (start && start.p) {
      const [x, y] = local(e);
      const dx = x - start.p[0], dy = y - start.p[1];
      if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
      tx = start.tx + dx; ty = start.ty + dy;
      clampPan(); apply();
    }
  });

  const up = e => {
    if (!pts.has(e.pointerId)) return;
    const [x, y] = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    if (pts.size === 0) {
      canvas.classList.remove('grabbing');
      if (!moved) {
        const p = hit && D.pois.find(q => q.id === hit.dataset.id);
        if (p && !hit.classList.contains('dot') && !hit.classList.contains('mute')) select(p, true);
        else if (k < nivs[lvl]._thr) zoomAt(nivs[lvl]._thr, x, y);
        else if (!p && sel) closeSheet();
      }
      hit = null;
    }
    start = null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    zoomAt(k * (e.deltaY < 0 ? 1.18 : 1 / 1.18), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });

  canvas.addEventListener('dblclick', e => {
    const r = canvas.getBoundingClientRect();
    zoomAt(k * 1.9, e.clientX - r.left, e.clientY - r.top);
  });
}

function focus(p) {
  if (p.nivel !== lvl) { setLevel(p.nivel, () => focus(p)); return; }
  const n = nivs[lvl], r = canvas.getBoundingClientRect();
  k = Math.max(k, n._thr * 1.35, kFit * 1.2);
  k = Math.min(k, kFit * MAX);
  tx = r.width / 2 - p.x * n.ancho * k;
  ty = r.height * 0.38 - p.y * n.alto * k;
  clampPan(); apply();
  select(p, true);
}

function select(p, skipFocus) {
  sel = p.id;
  const c = cats[p.categoria], n = nivs[p.nivel];
  $('sheetNum').textContent = p.numero;
  $('sheetNum').style.cssText = `background:${c.color};color:${c.colorTexto}`;
  $('sheetName').textContent = p.nombre;
  $('sheetMeta').textContent = `${c.nombre} · ${n.nombre}`;
  $('sheet').hidden = false;
  history.replaceState(null, '', '?poi=' + p.id);
  title(p);
  paint();
  if (!skipFocus) { const el = nodes.get(p.id); el && el.focus({ preventScroll: true }); }
}

function closeSheet() {
  if ($('sheet').hidden) return;
  $('sheet').hidden = true; sel = null;
  history.replaceState(null, '', location.pathname);
  title();
  paint();
}

function bindSearch() {
  const box = $('search'), q = $('q');
  $('btnSearch').onclick = () => {
    box.hidden = false;
    $('btnSearch').setAttribute('aria-expanded', 'true');
    q.value = ''; results(''); q.focus();
  };
  $('btnClose').onclick = closeSearch;
  q.oninput = () => results(q.value);
}

function closeSearch() {
  if ($('search').hidden) return;
  $('search').hidden = true;
  $('btnSearch').setAttribute('aria-expanded', 'false');
  $('btnSearch').focus();
}

function results(term) {
  const t = norm(term.trim());
  const list = t
    ? D.pois.filter(p => norm(p.nombre).includes(t) || norm(cats[p.categoria].nombre).includes(t))
    : D.pois;
  const box = $('lista');
  if (!list.length) { box.innerHTML = '<p class="empty">Sin resultados</p>'; return; }
  box.innerHTML = list.map(p => {
    const c = cats[p.categoria];
    return `<button class="res" data-id="${p.id}" role="option" aria-selected="false">
      <span class="badge" style="background:${c.color};color:${c.colorTexto}">${p.numero}</span>
      <span class="t"><strong>${p.nombre}</strong><span>${c.nombre} · ${nivs[p.nivel].nombre}</span></span>
    </button>`;
  }).join('');
  box.querySelectorAll('.res').forEach(b => b.onclick = () => {
    const p = D.pois.find(q2 => q2.id === b.dataset.id);
    closeSearch(); focus(p);
  });
}

/* Service worker: solo bajo http(s). En file:// no aplica y se omite en silencio. */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
})();
