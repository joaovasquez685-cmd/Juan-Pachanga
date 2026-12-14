/* ===== CONFIGURACIÓN (edita aquí) ===== */
const WA_NEGOCIO = "";            // Ej: "573001234567" (con el 57, sin espacios)
const LOGO_ARCHIVO = "";          // Ej: "img/logo.png" (logo para todos los clientes)
const ADMIN_PIN = "1234";         // Clave del modo administrador (cámbiala)

/* ===== ESTADO ===== */
const KEY = "jp_data_v12", OLD_KEY = "jp_data_v11";
const HH = 126;                   // alto del plano (el ancho siempre es 100)
const DEF = { mesa: 7, park: 8 }; // tamaño por defecto (% del ancho)
let admin = false, sel = null, items = [], res = [], zones = [], wa = "";
let last = null, mine = [], ref = "", wantPark = false, askOpen = false, zoom = 1;
let logo = "", logoOp = 25, logoRot = 0, logoMesaOn = false, lb = { x: 8, y: 8, w: 84, h: 84 };

const $ = id => document.getElementById(id);
const plan = $("plan"), wrap = $("planWrap");
const Y = u => +(u / HH * 100).toFixed(2);
const sizeOf = it => it.s || DEF[it.t];
const logoSrc = () => logo || LOGO_ARCHIVO;
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])) }
function hoy() { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10) }

/* ===== PLANO POR DEFECTO: 95 mesas + 20 parqueaderos ===== */
function defaults() {
  const cols = [7, 15.6, 24.2, 32.8, 41.4, 50, 58.6, 67.2, 75.8, 84.4, 93]; // 11 columnas
  const pts = [];
  // 18 mesas a los lados de la pista (3 filas x 6)
  [12.8, 21.4, 30].forEach(y => [0, 1, 2, 8, 9, 10].forEach(c => pts.push([cols[c], y, 4])));
  // 77 mesas en 7 filas de 11
  [4, 4, 6, 6, 6, 8, 8].forEach((cap, r) => cols.forEach(x => pts.push([x, 42 + 8.6 * r, cap])));
  const its = pts.map((a, i) => ({ id: "m" + i, t: "mesa", n: i + 1, x: a[0], y: Y(a[1]), cap: a[2] }));
  for (let i = 0; i < 20; i++) its.push({ id: "p" + i, t: "park", n: i + 1, x: +(9.5 + 9 * (i % 10)).toFixed(2), y: Y(i < 10 ? 111 : 119), cap: 1 });
  const z = (c, x, y, w, h, l) => ({ c, x, y: Y(y), w, h: Y(h), l });
  return {
    items: its,
    res: [],
    zones: [
      z("sala", 1.5, 1, 97, 99, ""),
      z("lot", 0, 104, 100, 22, "PARQUEADERO ABIERTO"),
      z("pista", 29.5, 10, 41, 23.5, "PISTA DE BAILE"),
      z("barra", 3, 2.5, 22, 5.5, "BARRA"),
      z("banos", 75, 2.5, 22, 5.5, "BAÑOS"),
      z("dj", 30, 2.5, 40, 5.5, "DJ / ESCENARIO"),
      z("ent", 38, 100.5, 24, 3, "ENTRADA")
    ]
  };
}

function load() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY) || "null") } catch (e) {}
  if (!d || !Array.isArray(d.items)) {
    d = defaults();
    try { const o = JSON.parse(localStorage.getItem(OLD_KEY) || "null"); if (o && o.wa) d.wa = o.wa } catch (e) {}
  }
  items = d.items;
  res = d.res || [];
  zones = d.zones || defaults().zones;
  wa = d.wa || WA_NEGOCIO;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ items, res, zones, wa })) } catch (e) {}
}

const fecha = $("fecha");
fecha.value = hoy();
fecha.min = hoy();
fecha.onchange = () => { render(); panelView() };
const busy = id => res.find(r => r.id === id && r.f === fecha.value);

/* ===== DIBUJAR ===== */
function render() {
  plan.querySelectorAll(".it,.z").forEach(e => e.remove());
  plan.style.aspectRatio = "100/" + HH;

  zones.forEach(z => {
    const d = document.createElement("div");
    d.className = "z " + z.c;
    d.style.cssText = `left:${z.x}%;top:${z.y}%;width:${z.w}%;height:${z.h}%`;
    if (z.g) d.style.backgroundSize = `${100 / z.g[0]}% ${100 / z.g[1]}%`;
    d.innerHTML = (z.l ? `<span>${esc(z.l)}</span>` : "") + ["tl", "tr", "bl", "br"].map(c => `<i class="h ${c}" data-c="${c}"></i>`).join("");
    d.addEventListener("pointerdown", e => zdown(e, z, d, null));
    d.querySelectorAll(".h").forEach(h => h.addEventListener("pointerdown", e => zdown(e, z, d, h.dataset.c)));
    plan.appendChild(d);
  });

  items.forEach(it => {
    const d = document.createElement("div");
    const b = busy(it.id);
    const nom = (it.t === "mesa" ? "Mesa " : "Parqueadero ") + it.n;
    d.className = "it " + it.t + " " + (b ? "busy" : "free") + (sel === it.id ? " sel" : "") + (wantPark && it.t === "park" && !b ? " pulse" : "");
    d.style.left = it.x + "%";
    d.style.top = it.y + "%";
    const s = sizeOf(it);
    d.style.width = s + "%";
    d.style.fontSize = `max(6px,${(s * .2).toFixed(2)}cqw)`;
    d.dataset.id = it.id;
    d.setAttribute("role", "button");
    d.tabIndex = 0;
    d.setAttribute("aria-label", nom + (b ? ", reservada" : ", disponible"));
    if (it.t === "mesa") {
      const lg = logoMesaOn && logoSrc() ? `<div class="mesa-logo" style="background-image:url('${logoSrc()}')"></div>` : "";
      const n = Math.min(it.cap, 16);
      d.innerHTML = `<b class="tp">${lg}M${it.n}<small>👥${it.cap}</small></b>` +
        Array.from({ length: n }, (_, i) => {
          const a = 2 * Math.PI * i / n - Math.PI / 2;
          return `<i class="ch" style="left:${50 + 47 * Math.cos(a)}%;top:${50 + 47 * Math.sin(a)}%"></i>`;
        }).join("");
    } else {
      d.innerHTML = `P${it.n}`;
    }
    d.addEventListener("pointerdown", e => { if (admin) down(e, it, d) });
    d.addEventListener("click", () => { if (!admin) pick(it, false) });
    d.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && !admin) { e.preventDefault(); pick(it, false) } });
    plan.appendChild(d);
  });
  stats();
  lista();
}

function stats() {
  const m = items.filter(i => i.t === "mesa"), p = items.filter(i => i.t === "park");
  const fm = m.filter(i => !busy(i.id)).length, fp = p.filter(i => !busy(i.id)).length;
  $("stats").innerHTML = `<span><b>${fm}</b> de ${m.length} mesas libres</span><span><b>${fp}</b> de ${p.length} parqueaderos libres</span>`;
}

/* ===== SELECCIONAR / ZOOM ===== */
function pick(it, fromSearch) {
  sel = it.id;
  plan.querySelectorAll(".it.sel").forEach(e => e.classList.remove("sel"));
  const el = plan.querySelector(`.it[data-id="${it.id}"]`);
  if (el) el.classList.add("sel");
  panelView();
  if (fromSearch) { focusItem(it); wrap.scrollIntoView({ behavior: "smooth", block: "nearest" }) }
  else $("panel").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function focusItem(it) {
  const x = it.x / 100 * plan.clientWidth, y = it.y / 100 * plan.clientHeight;
  wrap.scrollTo({ left: Math.max(0, x - wrap.clientWidth / 2), top: Math.max(0, y - wrap.clientHeight / 2), behavior: "smooth" });
}

function applyZoom() { plan.style.width = Math.round(wrap.clientWidth * zoom) + "px" }
$("zIn").onclick = () => { zoom = Math.min(3, zoom * 1.25); applyZoom() };
$("zOut").onclick = () => { zoom = Math.max(.6, zoom / 1.25); applyZoom() };
$("zFit").onclick = () => { zoom = 1; applyZoom() };
addEventListener("resize", applyZoom);

$("goMesa").onchange = e => {
  const n = +e.target.value;
  if (!n) return;
  const it = items.find(i => i.t === "mesa" && i.n === n);
  if (!it) { $("panel").innerHTML = `<h2>No existe la mesa ${n}</h2><p class="sub">Revisa el número e inténtalo de nuevo.</p>`; return }
  pick(it, true);
};

/* ===== MODO ADMIN: ARRASTRAR ===== */
function sz(it) {
  const s = sizeOf(it) / 100 * plan.clientWidth;
  return [s, it.t === "mesa" ? s : s / 1.6];
}

function hit(it, x, y) {
  const pw = plan.clientWidth, ph = plan.clientHeight, [w, h] = sz(it);
  return items.some(o => {
    if (o === it) return false;
    const [w2, h2] = sz(o);
    return Math.abs((x - o.x) / 100 * pw) < (w + w2) / 2 + 3 && Math.abs((y - o.y) / 100 * ph) < (h + h2) / 2 + 3;
  });
}

let drag = null;
function down(e, it, el) {
  e.preventDefault();
  sel = it.id;
  drag = { it, moved: false };
  el.setPointerCapture(e.pointerId);
  el.onpointermove = ev => {
    if (!drag) return;
    drag.moved = true;
    const r = plan.getBoundingClientRect();
    const nx = Math.max(3, Math.min(97, (ev.clientX - r.left) / r.width * 100));
    const ny = Math.max(3, Math.min(97, (ev.clientY - r.top) / r.height * 100));
    if (!hit(it, nx, ny)) { it.x = nx; it.y = ny } else if (!hit(it, nx, it.y)) it.x = nx; else if (!hit(it, it.x, ny)) it.y = ny;
    el.style.left = it.x + "%";
    el.style.top = it.y + "%";
  };
  el.onpointerup = () => { drag = null; save(); render(); panelView() };
  panelView();
}

function zdown(e, z, el, c) {
  if (!admin) return;
  e.preventDefault();
  e.stopPropagation();
  const r = plan.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, o = { x: z.x, y: z.y, w: z.w, h: z.h }, t = e.currentTarget;
  let mv = false;
  t.setPointerCapture(e.pointerId);
  t.onpointermove = ev => {
    const dx = (ev.clientX - sx) / r.width * 100, dy = (ev.clientY - sy) / r.height * 100;
    if (Math.abs(dx) + Math.abs(dy) > .5) mv = true;
    let x = o.x, y = o.y, w = o.w, h = o.h;
    if (!c) {
      x = Math.max(0, Math.min(100 - o.w, o.x + dx));
      y = Math.max(0, Math.min(100 - o.h, o.y + dy));
    } else {
      if (c.includes("l")) { x = Math.min(o.x + o.w - 2, Math.max(0, o.x + dx)); w = o.x + o.w - x }
      if (c.includes("r")) { w = Math.max(2, Math.min(100 - o.x, o.w + dx)) }
      if (c.includes("t")) { y = Math.min(o.y + o.h - 1, Math.max(0, o.y + dy)); h = o.y + o.h - y }
      if (c.includes("b")) { h = Math.max(1, Math.min(100 - o.y, o.h + dy)) }
    }
    Object.assign(z, { x, y, w, h });
    el.style.left = x + "%";
    el.style.top = y + "%";
    el.style.width = w + "%";
    el.style.height = h + "%";
  };
  t.onpointerup = () => { t.onpointermove = null; save(); if (!c && !mv) { sel = null; zpanel(z) } };
}

function zpanel(z) {
  $("panel").innerHTML = `<h2>Recuadro: ${esc(z.l || z.c)}</h2><div class="row"><div><label>Texto</label><input id="zL" value="${esc(z.l)}"></div></div>${z.g ? `<div class="row"><div><label>Columnas</label><input type="number" id="zC" min="1" max="12" value="${z.g[0]}"></div><div><label>Filas</label><input type="number" id="zR" min="1" max="12" value="${z.g[1]}"></div></div>` : ""}<button id="zS">Guardar</button> <button class="del" id="zD">Eliminar recuadro</button>`;
  $("zS").onclick = () => { z.l = $("zL").value; if ($("zC")) z.g = [Math.max(1, +$("zC").value || 1), Math.max(1, +$("zR").value || 1)]; save(); render(); zpanel(z) };
  $("zD").onclick = () => { zones = zones.filter(q => q !== z); save(); render(); $("panel").innerHTML = "<h2>Recuadro eliminado</h2>" };
}

/* ===== CONFIRMACIÓN Y WHATSAPP ===== */
function waUrl() {
  const L = mine.map(m => "• " + m.nom + " - " + (m.t === "mesa" ? "Personas: " : "Placa: ") + m.x);
  return "https://wa.me/" + wa + "?text=" + encodeURIComponent("Reserva Juan Pachanga\nCódigo: " + ref + "\nFecha: " + fecha.value + "\nNombre: " + last.n + "\nCelular: " + last.t + "\n" + L.join("\n"));
}

function showConf() {
  const c = $("conf"), b = $("cfBox");
  const rows = mine.map(m => `<li><span>${esc(m.nom)}</span><b>${m.t === "mesa" ? esc(m.x) + " personas" : "Placa " + esc(m.x)}</b></li>`).join("");
  const lk = wa ? `<a href="${waUrl()}" target="_blank" rel="noopener" style="background:#25d366;color:#06210f;font-weight:700;padding:9px 14px;border-radius:8px;text-decoration:none">Enviar por WhatsApp</a>` : "";
  b.innerHTML = `<h2>✅ Confirmación de reserva</h2><p class="sub" style="margin:0 0 8px">Juan Pachanga · Código ${ref}</p><ul><li><span>Nombre</span><b>${esc(last.n)}</b></li><li><span>Celular</span><b>${esc(last.t)}</b></li><li><span>Fecha</span><b>${esc(mine[0] ? mine[0].f : fecha.value)}</b></li>${rows}</ul><div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;align-items:center">${lk}<button class="alt" id="cfX">Cerrar</button></div>`;
  c.style.display = "flex";
  $("cfX").onclick = () => { c.style.display = "none" };
}

function finalBtns() {
  const w = wa ? `<p><a id="waBtn" href="${waUrl()}" target="_blank" rel="noopener" style="display:inline-block;background:#25d366;color:#06210f;font-weight:700;padding:10px 14px;border-radius:8px;text-decoration:none">Enviar reserva por WhatsApp</a></p>` : "";
  return w + `<button class="alt" id="cfBtn">Confirmación de reserva</button>`;
}

/* ===== PANEL DE RESERVA / EDICIÓN ===== */
function panelView() {
  const p = $("panel");
  const it = items.find(i => i.id === sel);
  if (!it) return;
  const nom = it.t === "mesa" ? "Mesa " + it.n : "Parqueadero " + it.n;
  const r = busy(it.id);
  let h = `<h2>${nom}</h2>`;
  if (it.t === "mesa") h += `<p class="sub" style="margin:0">Capacidad: <b>${it.cap} personas</b></p>`;
  else h += `<p class="sub" style="margin:0">Espacio para 1 vehículo</p>`;

  if (admin) {
    h += `<div class="row"><div><label>Número</label><input type="number" id="eN" min="1" value="${it.n}"></div>`;
    if (it.t === "mesa") h += `<div><label>Personas que caben</label><input type="number" id="eC" min="1" max="30" value="${it.cap}"></div>`;
    h += `</div><div class="row"><div><label>Tamaño</label><input type="range" id="eS" min="3" max="30" step=".5" value="${sizeOf(it)}"></div></div><button id="eSave">Guardar cambios</button> <button class="del" id="eDel">Eliminar</button>`;
  } else if (it.t === "park" && !(wantPark || askOpen) && !r) {
    h += `<p class="msg">El parqueadero es solo para clientes que traen carro. Primero reserva tu mesa y, cuando te pregunte ¿Desea parqueadero?, responde que sí.</p>`;
  } else if (r) {
    h += `<p class="msg">Ya está reservado para esta fecha. Prueba con otro lugar u otra fecha.</p>`;
  } else {
    h += `<div class="row"><div><label>Nombre</label><input id="rN" maxlength="40" placeholder="Tu nombre"></div><div><label>Celular</label><input id="rT" inputmode="numeric" maxlength="10" placeholder="3001234567"></div></div>`;
    h += it.t === "mesa"
      ? `<div class="row"><div><label>Número de personas (máx. ${it.cap})</label><input type="number" id="rX" min="1" max="${it.cap}" value="${it.cap}"></div></div>`
      : `<div class="row"><div><label>Placa del vehículo</label><input id="rX" maxlength="6" placeholder="ABC123" style="text-transform:uppercase"></div></div>`;
    h += `<button id="rGo">Reservar ${nom}</button><div class="msg" id="rMsg"></div>`;
  }
  p.innerHTML = h;

  if ($("eS")) $("eS").oninput = e => { const old = sizeOf(it), v = +e.target.value; it.s = v; if (hit(it, it.x, it.y)) { it.s = old; e.target.value = old; return } save(); render() };
  if ($("eSave")) $("eSave").onclick = () => { it.n = +$("eN").value || it.n; if ($("eC")) it.cap = Math.max(1, +$("eC").value || it.cap); save(); render(); panelView() };
  if ($("eDel")) $("eDel").onclick = () => { items = items.filter(i => i !== it); res = res.filter(x => x.id !== it.id); sel = null; save(); render(); p.innerHTML = "<h2>Elemento eliminado</h2>" };
  if (last && it.t === "park" && $("rN")) { $("rN").value = last.n; $("rT").value = last.t }
  if ($("rN")) $("rN").oninput = e => { e.target.value = e.target.value.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ ]/g, "") };
  if (it.t === "park" && $("rX")) $("rX").oninput = e => { e.target.value = e.target.value.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 6) };
  if ($("rT")) $("rT").oninput = e => { e.target.value = e.target.value.replace(/\D/g, "") };

  if ($("rGo")) $("rGo").onclick = () => {
    const n = $("rN").value.trim(), t = $("rT").value.trim(), x = $("rX").value.trim();
    if (n.length < 2) { $("rMsg").textContent = "El nombre debe tener solo letras."; return }
    if (t.length !== 10) { $("rMsg").textContent = "El celular debe tener 10 números."; return }
    if (!x) { $("rMsg").textContent = "Completa " + (it.t === "mesa" ? "el número de personas." : "la placa."); return }
    if (it.t === "mesa" && (+x < 1 || +x > it.cap)) { $("rMsg").textContent = "Esta mesa admite máximo " + it.cap + " personas."; return }
    res.push({ id: it.id, f: fecha.value, n, t, x, nom });
    wantPark = false;
    askOpen = it.t === "mesa";
    save();
    render();
    panelView();
    if (it.t === "mesa" || !(last && last.n === n && last.t === t)) { mine = []; ref = "JP" + Date.now().toString().slice(-6) }
    mine.push({ nom, t: it.t, x, f: fecha.value });
    last = { n, t };
    const ok = `<p class="msg">¡Listo ${esc(n)}! Reservaste ${nom} para el ${fecha.value}.</p>`;
    if (it.t === "mesa") {
      p.insertAdjacentHTML("beforeend", ok + `<div class="msg" style="margin-top:14px"><b>¿Desea parqueadero?</b></div><div style="display:flex;gap:8px;margin-top:8px"><button id="pkY">Sí, quiero parqueadero</button><button class="alt" id="pkN">No, gracias</button></div>`);
      $("pkY").onclick = () => {
        wantPark = true; sel = null; render();
        $("pkY").parentElement.innerHTML = "<span class='msg'>Toca un parqueadero verde que parpadea, abajo en el plano.</span>";
        const pk = items.find(i => i.t === "park" && !busy(i.id));
        if (pk) { focusItem(pk); wrap.scrollIntoView({ behavior: "smooth", block: "nearest" }) }
      };
      $("pkN").onclick = () => {
        wantPark = false; askOpen = false; render();
        const bx = $("pkN").parentElement;
        bx.style.display = "block";
        bx.innerHTML = "<span class='msg'>Listo, sin parqueadero. Ya puedes enviar tu reserva.</span>" + finalBtns();
        $("cfBtn").onclick = showConf;
      };
    } else {
      p.insertAdjacentHTML("beforeend", ok + finalBtns());
      $("cfBtn").onclick = showConf;
    }
  };
}

/* ===== LISTA DE RESERVAS ===== */
function lista() {
  const l = $("lista");
  const rs = res.filter(r => admin || r.f === fecha.value).sort((a, b) => a.f < b.f ? -1 : 1);
  l.innerHTML = rs.length ? "" : "<li style='color:var(--mut)'>Aún no hay reservas para esta fecha.</li>";
  rs.forEach(r => {
    const li = document.createElement("li");
    li.innerHTML = admin
      ? `<span><b>${esc(r.nom)}</b> · ${esc(r.f)} · ${esc(r.n)} · ${esc(r.t)} · ${esc(r.x)}</span>`
      : `<span><b>${esc(r.nom)}</b> · reservado</span>`;
    if (admin) {
      const b = document.createElement("button");
      b.className = "del"; b.textContent = "Cancelar";
      b.onclick = () => { res = res.filter(z => z !== r); save(); render(); panelView() };
      li.appendChild(b);
    }
    l.appendChild(li);
  });
}

/* ===== BOTONES DE ADMIN ===== */
$("btnAdmin").onclick = () => {
  if (!admin) {
    const p = prompt("Clave de administrador:");
    if (p === null) return;
    if (p !== ADMIN_PIN) { alert("Clave incorrecta"); return }
  }
  admin = !admin;
  document.body.classList.toggle("admin", admin);
  $("btnAdmin").textContent = admin ? "Salir del modo administrador" : "Modo administrador";
  if (!admin) { document.body.classList.remove("logomove"); $("logoM").textContent = "Mover / agrandar logo" }
  render();
  panelView();
};

function add(t) {
  const arr = items.filter(i => i.t === t);
  const n = arr.length ? Math.max(...arr.map(i => i.n)) + 1 : 1;
  const it = { id: t[0] + Date.now(), t, n, x: 50, y: t === "mesa" ? Y(36) : Y(124), cap: t === "mesa" ? 4 : 1 };
  let f = false;
  const y0 = t === "mesa" ? 3 : Y(105), y1 = t === "mesa" ? 97 : 97;
  for (let y = y0; y < y1 && !f; y += 1.5)
    for (let x = 5; x < 95 && !f; x += 1.5)
      if (!hit(it, x, y)) { it.x = x; it.y = y; f = true }
  items.push(it);
  sel = it.id;
  save();
  render();
  panelView();
  if (!f) $("panel").insertAdjacentHTML("beforeend", `<p class="msg">No había un hueco libre: ${t === "mesa" ? "la mesa" : "el parqueadero"} quedó encima de otro. Arrástrala a donde quieras o hazla más pequeña.</p>`);
  focusItem(it);
}

$("addMesa").onclick = () => add("mesa");
$("addPark").onclick = () => add("park");
$("addZ").onclick = () => { zones.push({ c: "custom", x: 35, y: 50, w: 20, h: 8, l: "NUEVO", g: [2, 1] }); save(); render() };

$("reset").onclick = () => {
  if (!confirm("¿Restablecer el plano original (95 mesas y 20 parqueaderos)? Se pierde la posición que acomodaste. Las reservas se conservan.")) return;
  const d = defaults();
  items = d.items; zones = d.zones;
  res = res.filter(r => items.some(i => i.id === r.id));
  sel = null;
  save(); render();
  $("panel").innerHTML = "<h2>Plano restablecido</h2>";
};

/* ===== LOGO DE FONDO ===== */
function applyLogo() {
  const el = $("logoImg"), b = $("logo"), src = logoSrc();
  el.style.backgroundImage = src ? `url("${src}")` : "none";
  el.style.opacity = logoOp / 100;
  b.style.left = lb.x + "%";
  b.style.top = lb.y + "%";
  b.style.width = lb.w + "%";
  b.style.height = lb.h + "%";
  b.style.transform = `rotate(${logoRot}deg)`;
  const prev = $("logoPreview");
  if (src) prev.innerHTML = `<img src="${src}" alt="" style="max-width:100%;max-height:120px;border-radius:6px;opacity:${logoOp / 100};transform:rotate(${logoRot}deg)">`;
  else prev.textContent = "Aún no has subido un logo";
  if (logoMesaOn) render();
}

try {
  logo = localStorage.getItem("jp_logo") || "";
  logoOp = +(localStorage.getItem("jp_logo_op") || 25);
  logoRot = +(localStorage.getItem("jp_logo_rot") || 0);
  logoMesaOn = localStorage.getItem("jp_logo_mesa") === "1";
  lb = JSON.parse(localStorage.getItem("jp_logo_box") || "null") || lb;
} catch (e) {}

$("logoO").value = logoOp;
$("logoOpVal").textContent = logoOp;
$("logoMesa").checked = logoMesaOn;

$("logoF").onchange = e => {
  const f = e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, 800 / Math.max(im.width, im.height));
      const c = document.createElement("canvas");
      c.width = Math.round(im.width * k);
      c.height = Math.round(im.height * k);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      logo = c.toDataURL("image/png");
      try { localStorage.setItem("jp_logo", logo) } catch (x) {}
      applyLogo();
    };
    im.src = r.result;
  };
  r.readAsDataURL(f);
};

$("logoO").oninput = e => {
  logoOp = +e.target.value;
  $("logoOpVal").textContent = logoOp;
  try { localStorage.setItem("jp_logo_op", logoOp) } catch (x) {}
  applyLogo();
};

$("logoR").onclick = () => {
  logoRot = (logoRot + 45) % 360;
  try { localStorage.setItem("jp_logo_rot", logoRot) } catch (x) {}
  applyLogo();
};

$("logoMesa").onchange = e => {
  logoMesaOn = e.target.checked;
  try { localStorage.setItem("jp_logo_mesa", logoMesaOn ? "1" : "0") } catch (x) {}
  applyLogo();
};

$("logoX").onclick = () => {
  logo = "";
  logoRot = 0;
  try { localStorage.removeItem("jp_logo"); localStorage.removeItem("jp_logo_rot") } catch (x) {}
  applyLogo();
};

function ldown(e, c) {
  if (!document.body.classList.contains("logomove")) return;
  e.preventDefault();
  e.stopPropagation();
  const r = plan.getBoundingClientRect(), sx = e.clientX, sy = e.clientY, o = { ...lb }, t = e.currentTarget;
  t.setPointerCapture(e.pointerId);
  t.onpointermove = ev => {
    const dx = (ev.clientX - sx) / r.width * 100, dy = (ev.clientY - sy) / r.height * 100;
    let x = o.x, y = o.y, w = o.w, h = o.h;
    if (!c) {
      x = Math.max(-50, Math.min(100 - o.w + 50, o.x + dx));
      y = Math.max(-50, Math.min(100 - o.h + 50, o.y + dy));
    } else {
      if (c.includes("l")) { x = Math.min(o.x + o.w - 5, o.x + dx); w = o.x + o.w - x }
      if (c.includes("r")) { w = Math.max(5, o.w + dx) }
      if (c.includes("t")) { y = Math.min(o.y + o.h - 5, o.y + dy); h = o.y + o.h - y }
      if (c.includes("b")) { h = Math.max(5, o.h + dy) }
    }
    lb = { x, y, w, h };
    applyLogo();
  };
  t.onpointerup = () => { t.onpointermove = null; try { localStorage.setItem("jp_logo_box", JSON.stringify(lb)) } catch (x) {} };
}

["tl", "tr", "bl", "br"].forEach(c => {
  const i = document.createElement("i");
  i.className = "lh " + c;
  i.addEventListener("pointerdown", e => ldown(e, c));
  $("logo").appendChild(i);
});
$("logo").addEventListener("pointerdown", e => ldown(e, null));

$("logoM").onclick = () => {
  const on = document.body.classList.toggle("logomove");
  $("logoM").textContent = on ? "Listo (terminar de mover logo)" : "Mover / agrandar logo";
};

/* ===== ARRANQUE ===== */
load();
$("wa").value = wa;
$("wa").oninput = e => { e.target.value = e.target.value.replace(/\D/g, ""); wa = e.target.value; save() };
zoom = wrap.clientWidth && wrap.clientWidth < 720 ? 720 / wrap.clientWidth : 1;
applyZoom();
applyLogo();
render();