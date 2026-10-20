(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const log = $("#log"), inp = $("#inp"), statusEl = $("#status"), sheet = $("#sheet");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  let F, items = {}, cart = {}, mode = null, res = {}, ord = {}, chain = Promise.resolve(), lastOut = [], cartNote = null, seq = 1042;

  const money = (n) => "S/ " + n.toFixed(2);
  const now = () => new Date().toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit", hour12: false });
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? Math.min(ms, 120) : ms));
  const TK1 = '<svg class="tk" viewBox="0 0 16 11" aria-hidden="true"><path fill="currentColor" d="M11.1.6l1 .9-6.9 7.9L1.3 5.6l.9-1 3 2.6z"/></svg>';
  const TK2 = '<svg class="tk" viewBox="0 0 16 11" aria-hidden="true"><path fill="currentColor" d="M11.1.6l1 .9-6.9 7.9L1.3 5.6l.9-1 3 2.6zM15 .6l1 .9-6.9 7.9-1.1-1.1.9-1 .2.2z"/></svg>';
  const scroll = () => requestAnimationFrame(() => (log.scrollTop = log.scrollHeight));
  const add = (el) => { log.appendChild(el); scroll(); return el; };

  function bubble(html, side, extra = "") {
    const prev = log.lastElementChild;
    const same = prev && prev.classList.contains("m") && prev.classList.contains(side);
    const el = document.createElement("div");
    el.className = `m ${side} ${extra} ${same ? "same" : ""}`;
    const tick = side === "out" ? `<span class="tkw" aria-label="Enviado">${TK1}</span>` : "";
    el.innerHTML = `${html}<span class="meta">${now()}${tick}</span>`;
    return add(el);
  }
  const text = (t) => `<p>${esc(t)}</p>`;

  function userSays(t) {
    disableOld();
    const el = bubble(text(t), "out");
    const tw = el.querySelector(".tkw");
    lastOut.push(tw);
    setTimeout(() => { if (!tw.dataset.read) { tw.innerHTML = TK2; tw.setAttribute("aria-label", "Entregado"); } }, reduce ? 50 : 450);
  }
  function markRead() {
    lastOut.forEach((tw) => { tw.dataset.read = 1; tw.innerHTML = TK2; tw.querySelector(".tk").classList.add("read"); tw.setAttribute("aria-label", "Leído"); });
    lastOut = [];
  }
  function disableOld() { log.querySelectorAll(".btns button, .m .act[data-go]").forEach((b) => (b.disabled = true)); }

  // Bot output queue with typing indicator
  function bot(fn, delay = 650) {
    document.body.dataset.busy = (+document.body.dataset.busy || 0) + 1;
    chain = chain.then(async () => {
      await wait(250); markRead();
      statusEl.textContent = mode === "human" ? "Lucía está escribiendo..." : "escribiendo..."; statusEl.classList.add("typing");
      const ty = add(Object.assign(document.createElement("div"), { className: "typing", innerHTML: "<i></i><i></i><i></i>" }));
      ty.setAttribute("aria-label", "Escribiendo");
      await wait(delay);
      ty.remove(); statusEl.textContent = mode === "human" ? "Lucía · en línea" : "Cuenta de empresa"; statusEl.classList.remove("typing");
      fn();
      document.body.dataset.busy = +document.body.dataset.busy - 1;
    });
    return chain;
  }
  const say = (t, d) => bot(() => bubble(text(t), "in"), d ?? Math.min(1300, 420 + t.length * 9));

  function buttons(list) {
    bot(() => {
      const w = document.createElement("div"); w.className = "btns";
      list.forEach(([label, go]) => {
        const b = document.createElement("button"); b.type = "button"; b.textContent = label; b.dataset.go = go; b.dataset.label = label;
        w.appendChild(b);
      });
      add(w);
    }, 200);
  }
  function listMsg(cfg, body = "Elige una opción de la lista.") {
    bot(() => {
      const el = bubble(`${text(body)}<button class="act" type="button" data-list><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 5h18v2H3zm0 6h18v2H3zm0 6h18v2H3z"/></svg>${esc(cfg.label)}</button>`, "in");
      el.querySelector("[data-list]").addEventListener("click", () => openSheet(cfg));
    }, 300);
  }
  function openSheet(cfg) {
    $("#sheetT").textContent = cfg.title;
    const rows = $("#rows"); rows.innerHTML = "";
    cfg.rows.forEach(([label, go, sub]) => {
      const b = document.createElement("button"); b.className = "row"; b.type = "button";
      b.innerHTML = `<span>${esc(label)}${sub ? `<small>${esc(sub)}</small>` : ""}</span><i class="rd" aria-hidden="true"></i>`;
      b.addEventListener("click", () => { closeSheet(); pick(label, go); });
      rows.appendChild(b);
    });
    sheet.hidden = false; rows.querySelector("button")?.focus();
  }
  function closeSheet() { sheet.hidden = true; inp.focus({ preventScroll: true }); }
  $("#sheetX").addEventListener("click", closeSheet);
  sheet.addEventListener("click", (e) => { if (e.target === sheet) closeSheet(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !sheet.hidden) closeSheet(); });

  log.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-go]"); if (!b || b.disabled) return;
    if (b.dataset.add) return addToCart(b);
    pick(b.dataset.label, b.dataset.go);
  });

  function pick(label, go) { userSays(label); route(go); }

  function runState(id) {
    const s = F.states[id]; if (!s) return route("fallback");
    (s.say || []).forEach((t) => say(t));
    if (s.action) actions[s.action]();
    if (s.buttons) buttons(s.buttons);
    if (s.list) listMsg(s.list);
  }

  function catalog(list) {
    bot(() => {
      const c = document.createElement("div"); c.className = "carousel"; c.setAttribute("aria-label", "Productos");
      list.forEach((it, i) => {
        const n = cart[it.id] || 0;
        c.insertAdjacentHTML("beforeend", `<article class="pc"><img src="${it.img}" alt="${esc(it.name)}" width="480" height="360" ${i > 1 ? 'loading="lazy"' : ""} decoding="async"><div class="bd"><h3>${esc(it.name)}</h3><p class="d">${esc(it.desc)}</p><span class="pr">${money(it.price)}</span></div><button class="act ${n ? "added" : ""}" type="button" data-go="add" data-add="${it.id}">${n ? `Agregado (${n}) · agregar otro` : "Agregar al pedido"}</button></article>`);
      });
      add(c);
    }, 500);
  }

  function cartTotals() {
    let count = 0, sub = 0;
    for (const [id, q] of Object.entries(cart)) { count += q; sub += items[id].price * q; }
    return { count, sub };
  }
  function addToCart(b) {
    const id = b.dataset.add; cart[id] = (cart[id] || 0) + 1;
    document.querySelectorAll(`[data-add="${id}"]`).forEach((x) => { x.classList.add("added"); x.textContent = `Agregado (${cart[id]}) · agregar otro`; });
    const { count, sub } = cartTotals();
    if (cartNote && log.lastElementChild === cartNote.nextElementSibling) { cartNote.nextElementSibling.remove(); cartNote.remove(); }
    cartNote = bubble(text(`Listo, agregué ${items[id].name}. Llevas ${count} ${count === 1 ? "producto" : "productos"} · ${money(sub)}`), "in");
    const w = document.createElement("div"); w.className = "btns";
    F.states.afterAdd.buttons.forEach(([l, g]) => { const x = document.createElement("button"); x.type = "button"; x.textContent = l; x.dataset.go = g; x.dataset.label = l; w.appendChild(x); });
    add(w);
  }
  function receipt(title, extraRows = [], withDelivery = false) {
    const { sub } = cartTotals();
    const rows = Object.entries(cart).map(([id, q]) => `<div class="r"><span>${q} × ${esc(items[id].name)}</span><span>${money(items[id].price * q)}</span></div>`).join("");
    const del = withDelivery ? F.business.delivery : 0;
    return `<div class="rcpt"><h4>${esc(title)}</h4>${rows}<div class="r"><span>Subtotal</span><span>${money(sub)}</span></div>${withDelivery ? `<div class="r"><span>Delivery</span><span>${money(del)}</span></div>` : ""}${extraRows.map(([a, b]) => `<div class="r"><span>${esc(a)}</span><span>${esc(b)}</span></div>`).join("")}<div class="r t"><span>Total (incluye IGV)</span><span>${money(sub + del)}</span></div></div>`;
  }

  function dayLabel(d, i) {
    const base = `${DAYS[d.getDay()]} ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
    return i === 0 ? `Hoy, ${base}` : i === 1 ? `Mañana, ${base}` : base[0].toUpperCase() + base.slice(1);
  }
  const days = () => Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + i); return d; });

  const actions = {
    catalog_all() { catalog(F.menu.flatMap((c) => c.items)); },
    show_hours() {
      bot(() => bubble(`<div class="rcpt"><h4>Horario de atención</h4>${F.hours.map(([d, h]) => `<div class="r"><span>${d}</span><span>${h}</span></div>`).join("")}<div class="r" style="margin-top:6px"><span>${esc(F.address)}</span></div></div>`, "in", "card-r"), 700);
    },
    ask_date() {
      const ds = days(); res = {};
      const rows = ds.map((d, i) => [dayLabel(d, i), "date:" + i, d.getDay() === 1 ? "Cerrado" : ""]);
      listMsg({ label: "Elegir fecha", title: "Fecha de la reserva", rows }, "Atendemos de martes a domingo.");
    },
    handoff() {
      mode = "human";
      bot(() => {}, 900);
      bot(() => bubble(`<p style="color:#7a2e1c;font-weight:600;font-size:13px;margin-bottom:2px">Lucía · Equipo Tambo Alcanfor</p>${text("Hola, soy Lucía. Ya leí tu conversación. Cuéntame, ¿en qué te ayudo?")}`, "in"), 1500);
      buttons([["Volver al asistente", "bot"]]);
    },
  };

  function route(go) {
    const [k, v] = go.split(":");
    if (k !== "bot" && mode === "human" && !["start"].includes(k)) {}
    switch (k) {
      case "cat": {
        const c = F.menu[+v]; say(`${c.cat}. Desliza para ver todos.`, 500); catalog(c.items);
        buttons([["Ver carrito", "cart"], ["Otra categoría", "menu"], ["Volver al inicio", "start"]]); return;
      }
      case "cart": {
        const { count } = cartTotals();
        if (!count) { say("Tu carrito está vacío. Te muestro la carta para que elijas."); return route("order"); }
        const html = receipt("Tu pedido");
        bot(() => bubble(html, "in"), 600);
        buttons([["Confirmar pedido", "checkout"], ["Seguir pidiendo", "order"], ["Vaciar carrito", "clear"]]); return;
      }
      case "clear": cart = {}; say("Listo, vacié tu carrito."); buttons([["Ver la carta", "menu"], ["Volver al inicio", "start"]]); return;
      case "checkout": ord = {}; say("¿Cómo prefieres recibirlo?"); buttons([[`Delivery (+${money(F.business.delivery)})`, "ship:del"], ["Recojo en el local", "ship:pick"]]); return;
      case "ship":
        ord.del = v === "del";
        if (ord.del) { mode = "address"; say("Escríbeme la dirección de entrega y una referencia. Es una demo: puedes inventarla."); }
        else askPay();
        return;
      case "pay": ord.pay = F.payments[+v]; return finishOrder();
      case "date": {
        const d = days()[+v];
        if (d.getDay() === 1) { say("Los lunes el local está cerrado. Elige otro día, por favor."); return actions.ask_date(); }
        res.date = dayLabel(d, +v); res.sun = d.getDay() === 0;
        const slots = F.slots.filter((s) => !res.sun || s < "17:00");
        say("¿A qué hora?"); listMsg({ label: "Elegir hora", title: "Hora", rows: slots.map((s) => [s, "time:" + s, s < "17:00" ? "Almuerzo" : "Cena"]) }, "Horarios disponibles:"); return;
      }
      case "time": res.time = go.slice(5); say("¿Para cuántas personas?"); buttons([["2 personas", "ppl:2"], ["4 personas", "ppl:4"]]);
        listMsg({ label: "Otra cantidad", title: "Personas", rows: [1, 3, 5, 6, 7, 8, 10].map((n) => [`${n} ${n === 1 ? "persona" : "personas"}`, "ppl:" + n, n >= 8 ? "Mesa grande, sujeto a confirmación" : ""]) }, "O elige otra cantidad:"); return;
      case "ppl": res.ppl = +v; mode = "name"; say("¿A nombre de quién dejo la reserva?"); return;
      case "rconfirm": {
        const code = "R-" + (2300 + Math.floor(Math.random() * 600));
        bot(() => bubble(`<div class="rcpt"><h4>Reserva confirmada · ${code}</h4><div class="r"><span>Nombre</span><span>${esc(res.name)}</span></div><div class="r"><span>Fecha</span><span>${esc(res.date)}</span></div><div class="r"><span>Hora</span><span>${res.time}</span></div><div class="r"><span>Personas</span><span>${res.ppl}</span></div></div>`, "in"), 800);
        say("Te esperamos. Guardamos la mesa 15 minutos. Si necesitas cambiarla, escríbenos por aquí.");
        buttons([["Ver la carta", "menu"], ["Volver al inicio", "start"]]); return;
      }
      case "bot": mode = null; say("Listo, vuelves con el asistente virtual."); return runState("start");
      default: return runState(k);
    }
  }
  function askPay() {
    say("¿Cómo vas a pagar?");
    listMsg({ label: "Método de pago", title: "Método de pago", rows: F.payments.map((p, i) => [p, "pay:" + i, ""]) }, "Elige el método de pago:");
  }
  function finishOrder() {
    const code = "A-" + seq++;
    const extra = [["Entrega", ord.del ? "Delivery" : "Recojo en local"], ["Pago", ord.pay]];
    const html = receipt(`Pedido confirmado · ${code}`, extra, ord.del);
    bot(() => bubble(html, "in"), 900);
    say(ord.del ? `Gracias. Tu pedido llega en 35 a 45 minutos a: ${ord.addr}. Te aviso cuando salga el motorizado.` : "Gracias. Tu pedido estará listo para recoger en 25 minutos.");
    cart = {};
    buttons([["Reservar mesa", "reserve"], ["Hablar con una persona", "human"], ["Volver al inicio", "start"]]);
  }

  $("#bar").addEventListener("submit", (e) => {
    e.preventDefault();
    const t = inp.value.trim(); if (!t) return; inp.value = "";
    userSays(t);
    if (mode === "address") { mode = null; ord.addr = t; return askPay(); }
    if (mode === "name") {
      mode = null; res.name = t.slice(0, 40);
      say(`Confirmo: ${res.name}, ${res.date}, ${res.time}, ${res.ppl} ${res.ppl === 1 ? "persona" : "personas"}. ¿Está bien?`);
      return buttons([["Confirmar reserva", "rconfirm"], ["Cambiar datos", "reserve"]]);
    }
    if (mode === "human") {
      bot(() => bubble(`<p style="color:#7a2e1c;font-weight:600;font-size:13px;margin-bottom:2px">Lucía · Equipo Tambo Alcanfor</p>${text("Gracias, lo reviso y te confirmo en un momento. (En esta demo, una persona real respondería desde la bandeja del restaurante.)")}`, "in"), 1400);
      return buttons([["Volver al asistente", "bot"]]);
    }
    const low = t.toLowerCase();
    const hit = F.keywords.find(([re]) => new RegExp(re).test(low));
    route(hit ? hit[1] : "fallback");
  });

  $("#reset").addEventListener("click", () => location.reload());

  fetch("flow.json").then((r) => r.json()).then((j) => {
    F = j; F.menu.forEach((c) => c.items.forEach((it) => (items[it.id] = it)));
    runState("start");
  });
})();
