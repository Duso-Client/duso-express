import { rpc, demo } from './backend.js';
import * as ton from './music.js';
import { EN, setzeSprache, ladeNamen, name as nm } from './sprache.js';
import { hydrate, cached, direct, icon, kvGet, kvSet, vorladen } from './icons.js';

const $ = s => document.querySelector(s), app = $('#app'), dlg = $('#dlg');
const ls = { get: k => { try { return JSON.parse(localStorage.getItem('duso.' + k)); } catch { return null; } }, set: (k, v) => localStorage.setItem('duso.' + k, JSON.stringify(v)) };

/* ---------- HTML sicher zusammensetzen: alles wird escaped, außer h`...` selbst ---------- */
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = v => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(esc).join('') : v == null || v === false || v === true ? '' : String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const h = (t, ...v) => new Raw(t.reduce((a, s, i) => a + esc(v[i - 1]) + s));

const LOC = EN ? 'en-GB' : 'de-DE';
const num = n => Number(n).toLocaleString(LOC);
const DIA = new Raw('<svg viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true"><path fill="#0b3b3a" d="M3 1h6v1h1v1h1v1h1v3h-1v1h-1v1H9v1H8v1H7v1H5v-1H4v-1H3V9H2V8H1V7H0V4h1V3h1V2h1z"/><path fill="#36cfc4" d="M3 2h6v1h1v1h1v3h-1v1H9v1H8v1H7v1H5v-1H4V9H3V8H2V7H1V4h1V3h1z"/><path fill="#c6fff8" d="M3 3h3v1H4v2H2V4h1z"/><path fill="#1a9f97" d="M9 5h1v2H9v1H8v1H7v1H6V8h1V7h1V6h1z"/></svg>');
const dia = n => h`<span class="dia" title="${num(n)} Diamanten">${DI}${num(n)}</span>`;
// Ab 64 Dias steht auch da, wie viele Stacks das sind
const stacks = n => { const a = Math.floor(n / 64), b = n % 64; return `${num(a)} ${a === 1 ? 'Stack' : 'Stacks'}${b ? ` + ${b}` : ''}`; };
const diaS = n => n >= 64 ? h`<span class="dias">${dia(n)}<small>${stacks(n)}</small></span>` : dia(n);
// Echter Minecraft-Diamant; bis er geladen ist (oder falls das nicht klappt), der selbst gezeichnete
const DI = h`<i class="di" aria-hidden="true">${DIA}</i>`;
icon('minecraft:diamond').then(u => { document.documentElement.style.setProperty('--diamant', `url(${u})`); document.documentElement.classList.add('echt'); }).catch(() => {});
// Spielerkopf vom Minecraft-Skin; ohne Bild bleibt der Anfangsbuchstabe stehen
const kopf = n => h`<span class="kopf" aria-hidden="true">${n[0].toUpperCase()}<img alt="" loading="lazy" referrerpolicy="no-referrer" src="https://minotar.net/helm/${encodeURIComponent(n)}/64.png" data-kopf></span>`;
document.addEventListener('error', e => { const i = e.target; if (i.dataset?.kopf === undefined) return; if (i.src.includes('minotar.net')) i.src = i.src.replace('minotar.net', 'mineskin.eu'); else i.remove(); }, true);
const pic = i => { const k = i?.icon || '', u = k && cached(k); return u ? h`<img alt="" src="${u}">` : k && !direct(k) ? h`<img alt="" data-icon="${k}">` : h`<img alt="" class="fehlt">`; };

/* ---------- Zustand ---------- */
const S = { token: ls.get('token'), info: null, st: null, items: new Map(), rev: 0, view: 'shop', order: null, cat: '', q: '', only: '', sort: '', lager: 0, da: false, wegL: '', lsort: 'viel', shown: 0, cart: new Map((ls.get('cart') || []).map(([k, q]) => [String(k), q])), boardFilter: 'offen', boardSort: '', nach: '', pw: true };
const chef = () => S.st?.me.role === 'chef', prices = () => !!S.st?.me.prices, team = () => S.st && S.st.me.role !== 'kunde';
const call = (fn, a = {}) => rpc('duso_' + fn, { p_token: S.token, ...a });

let toastT;
function toast(m, bad) { const t = $('#toast'); t.textContent = m; t.className = bad ? 'bad' : ''; clearTimeout(toastT); toastT = setTimeout(() => t.textContent = '', bad ? 6000 : 3000); }
function fail(e) {
  if (e.message === 'SESSION') { leave(); toast('Du bist ausgeloggt. Log dich nochmal ein.', true); return; }
  const o = dlg.open && dlg.querySelector('.err'); if (o) { o.textContent = e.message; o.scrollIntoView({ block: 'nearest' }); } else toast(e.message, true);
}
function leave() { clearTimeout(pollT); S.token = null; ls.set('token', null); S.st = null; S.items.clear(); S.rev = 0; S.order = null; S.view = 'shop'; dlg.close(); gate(); }

/* ---------- Preise ---------- */
// Im Warenkorb steht "12" oder mit Verzauberung "12|mending:1,unbreaking:3"
const ench = () => S.st?.settings.enchants || [];
const teile = k => { const [id, e] = String(k).split('|'); return { id: +id, e: e ? Object.fromEntries(e.split(',').map(x => x.split(':')).map(([a, b]) => [a, +b])) : null }; };
const ckey = (id, e) => { const l = ench().filter(x => e?.[x.k]); return id + (l.length ? '|' + l.map(x => `${x.k}:${e[x.k]}`).join(',') : ''); };
const ROM = ['', 'I', 'II', 'III', 'IV', 'V'];
const eCost = (e, i) => e ? ench().reduce((a, x) => a + (e[x.k] ? i.vz_fest ?? x.ps?.[e[x.k] - 1] ?? e[x.k] * x.p : 0), 0) : 0;   // vz_fest: fester Preis pro Verzauberung
// Die Unheilvolle Flasche hat immer eine Stufe (ps = Aufpreis je Stufe), am Anfang Stufe I
const stufe = i => passt(i).find(x => x.ps), start = i => { const x = stufe(i); return x ? { [x.k]: 1 } : {}; };
const eText = e => ench().filter(x => e?.[x.k]).map(x => x.n + (x.max > 1 ? ' ' + ROM[e[x.k]] : '')).join(', ');
const passt = i => ench().filter(x => (i.vz || [i.icon]).some(k => new RegExp(x.on).test(k)));
const drin = id => [...S.cart.keys()].some(k => teile(k).id === id);
const cost = (i, q, e) => (i.price + eCost(e, i) * i.amount) * q;
const per = i => i.amount > 1 ? `pro ${num(i.amount)} Stück` : 'pro Stück';

/* ---------- Einlass ---------- */
const FLOAT = ['minecraft:grass_block', 'create:large_cogwheel', 'minecraft:diamond_pickaxe', 'create:mechanical_press', 'minecraft:dragon_egg', 'create:blaze_burner', 'farmersdelight:stove', 'minecraft:diamond_block'];
function gate(mode = S.info?.setup ? 'setup' : 'login', msg = '') {
  $('#cart').innerHTML = ''; document.title = S.info?.shop_name || 'Duso Express';
  const name = ls.get('name') || '';
  const form = mode === 'setup' ? h`<form class="ticket" data-form="setup"><h2>Shop einrichten</h2><p class="sm soft">Das geht nur einmal. Owner wird <b>Duso_gamer</b>.</p><input type="hidden" name="name" value="Duso_gamer" autocomplete="username">
      <label class="f">Dein Owner-Passwort<input name="pass" type="password" required minlength="8" autocomplete="new-password"><small>Mindestens 8 Zeichen. Denk dir ein geheimes aus.</small></label>
      <p class="sm">Deine Freunde kommen mit ihrem Username und einem eigenen Passwort rein. Das vergibst du unter „Leute“.</p>
      <p class="err" role="alert"></p><button class="btn">Shop eröffnen</button></form>`
    : mode === 'request' ? h`<form class="ticket" data-form="request"><h2>Konto erstellen</h2>${msg && h`<p class="ok">${msg}</p>`}
      <label class="f">Dein Minecraft-Username<input name="name" required maxlength="20" value="${S.gate?.name ?? name}" autocomplete="username"></label>
      <label class="f">Denk dir ein Passwort aus<input name="pass" type="password" required minlength="4" maxlength="60" autocomplete="new-password"><small>Mindestens 4 Zeichen. Duso_gamer kann es sehen, also nimm keins, das du woanders benutzt.</small></label>${ZEIG}
      <label class="f">Warum willst du rein?<textarea autocomplete="off" name="note" rows="3" maxlength="300" required></textarea></label>
      <label class="c"><input type="checkbox" name="spielt" value="1"> Ich spiele schon auf dem Server mit</label>
      <p class="err" role="alert"></p><button class="btn">Konto beantragen</button><button type="button" class="link" data-act="gate" data-m="login">Zurück</button></form>`
    : mode === 'warten' ? h`<section class="ticket"><h2>Deine Anfrage ist da</h2><p class="soft">Sobald Duso_gamer dich reinlässt, geht der Shop hier von allein auf. Ihr könnt solange schreiben.</p>
      <div class="chat klein">${reqChat(S.req, 'gast')}</div>
      <form autocomplete="off" class="schreib" data-form="reqsay"><input name="t" maxlength="500" required placeholder="Nachricht schreiben" aria-label="Nachricht" autocomplete="off"><button class="btn">Senden</button></form>
      <p class="err" role="alert"></p><button type="button" class="link" data-act="gate" data-m="login">Zurück zum Einloggen</button></section>`
    : h`<form class="ticket" data-form="login"><h2>Einsteigen</h2>${msg && h`<p class="ok">${msg}</p>`}
      <label class="f">Minecraft-Username<input name="name" required maxlength="20" value="${name}" autocomplete="username"></label>
      <label class="f">Dein Passwort<input name="pass" type="password" required autocomplete="current-password"><small>Groß und klein ist egal.</small></label>${ZEIG}
      <p class="err" role="alert"></p><button class="btn">Einloggen</button>${ls.get('anfrage') ? h`<button type="button" class="btn leer" data-act="gate" data-m="warten">Deine Anfrage ansehen</button>` : h`<button type="button" class="btn leer" data-act="gate" data-m="request">Konto erstellen</button>`}<button type="button" class="link" data-act="regeln">Regeln</button></form>`;
  app.innerHTML = h`<div class="gate">${sprachwahl()}${demo && DEMO}<div class="gate-in"><div><img class="gate-logo" src="logo.svg" alt=""><h1>${S.info?.shop_name || 'Duso Express'}</h1><p class="gate-text">Der Shop für unseren Create-Server. Alle Blöcke, alle Maschinen, bezahlt wird in Dias.</p></div>${form}</div><div class="schweb" aria-hidden="true">${FLOAT.map(k => h`<i>${pic({ icon: k })}</i>`)}</div></div>`.s;
  hydrate(app); app.querySelector('.ticket [autofocus]')?.focus();
}
// Chat zur Konto-Anfrage, oben steht der Grund. ich = 'gast' oder 'chef'
const reqChat = (q, ich) => [...(q.note ? [{ side: 'gast', author: q.name, body: q.note }] : []), ...q.messages].map((m, i, l) => h`<div class="msg ${m.side === ich ? 'mein' : ''}">${l[i - 1]?.side !== m.side && h`${kopf(m.author)}<b class="von">${m.author}${m.side === 'chef' && h` <i class="team">Owner</i>`}</b>`}<span class="blase">${m.body}${m.at && h`<small>${when(m.at).split(', ').pop()}</small>`}</span></div>`);
// Warteraum: fragt nach, bis der Owner entschieden hat. Danach geht es direkt in den Shop
let reqT, reqN = 0;
async function warten() {
  clearTimeout(reqT); const n = ++reqN, t = ls.get('anfrage'); if (!t) return gate();
  let r; try { r = await rpc('duso_request_state', { p_req: t }); } catch (e) { if (n !== reqN) return; if (!$('.gate')) gate(); toast(e.message, true); reqT = setTimeout(warten, 8000); return; }
  if (n !== reqN) { if (r.token) ls.set('anfrage', null); else return; }
  if (r.token) { reqN++; await login(r.token, r.name); ton.play('bestellt'); toast('Du bist drin! Viel Spaß im Shop.'); return; }
  if (r.weg) { ls.set('anfrage', null); S.req = null; return gate('login', 'Deine Anfrage gibt es nicht mehr. Frag am besten Duso_gamer.'); }
  const alt = S.req, da = $('[data-form=reqsay]'); S.req = r;
  if (!da) gate('warten'); else if (alt?.messages.length !== r.messages.length) { $('.chat').innerHTML = esc(reqChat(r, 'gast')); if (r.messages.at(-1)?.side === 'chef') ton.play('nachricht'); }
  if (!da || alt?.messages.length !== r.messages.length) $('.chat').scrollTop = 1e6;
  reqT = setTimeout(warten, document.hidden ? 8000 : 3000);
}
const ZEIG = h`<label class="c sm"><input type="checkbox" data-ch="zeig"> Passwort beim Eintippen anzeigen</label>`;
const DEMO = h`<p class="hinweis demo">Demo-Modus: Alles bleibt nur in diesem Browser. Damit deine Freunde mitmachen können, trag Supabase in config.js ein (siehe README).</p>`;

/* ---------- Laden ---------- */
let pollT;
async function sync() {
  const n = await call('state', { p_hash: S.st?.hash || '' });
  const old = S.st;
  if (!n.same) S.st = n;
  ton.offen(S.st.settings.is_open);
  const fresh = S.st.settings.items_rev !== S.rev ? await loadItems() : null;
  if (!old) return;
  if (!n.same) {
    const neu = team() && n.orders.find(o => o.status === 'neu' && o.unread && !old.orders.some(x => x.id === o.id));
    if (neu) { ton.play('bestellt'); toast(vk(neu) ? `${neu.customer} will was verkaufen!` : `Neue Bestellung von ${neu.customer}!`); }
    else {
      const o = n.orders.find(o => o.unread && o.updated_at !== old.orders.find(x => x.id === o.id)?.updated_at), m = o?.messages.at(-1);
      if (o) { ton.play('nachricht'); if (m && !m.event) toast(`${m.author} hat dir geschrieben.`); }
    }
    const weg = !team() && old.orders.find(o => !done(o) && !n.orders.some(x => x.id === o.id));
    if (weg) toast(vk(weg) ? 'Dein Verkauf wurde storniert.' : 'Deine Bestellung wurde storniert.');
    if (chef()) {
      const vor = q => old.requests?.find(x => x.id === q.id), da = n.requests.find(q => !vor(q)), schreibt = n.requests.find(q => vor(q)?.messages.length < q.messages.length && q.messages.at(-1).side === 'gast');
      if (da || schreibt) { ton.play('nachricht'); toast(da ? `${da.name} will rein!` : `${schreibt.name} hat dir geschrieben.`); }
    }
    if (!old.settings.is_open && n.settings.is_open && !team()) { ton.play('nachricht'); toast('Der Shop ist wieder offen!'); }
    if (S.view === 'orders' || S.view === 'people') paint(); else { head(); if (S.view === 'shop' && JSON.stringify(old.gutscheine) !== JSON.stringify(n.gutscheine)) obenTipps(); }
  }
  if (fresh) { for (const id of fresh) tile(id); counts(); cart(); lagerNeu(); dlgPreise(fresh); }
}
// Neue Preise auch dort zeigen, wo gerade ein Fenster offen ist (Kasse oder Item)
function dlgPreise(ids) {
  if (S.view !== 'manage' && S.neuerPreis.some(drin)) toast('Ein Preis in deinem Warenkorb hat sich geändert.');
  const f = dlg.open && dlg.querySelector('form'); if (!f) return;
  if (f.dataset.form === 'order') { if (!S.cart.size) return dlg.close(); if (!$('#co-lines').contains(document.activeElement)) coNeu(); else coSum(); }
  if (f.dataset.form !== 'add' || !ids.includes(+f.dataset.id)) return;
  const i = S.items.get(+f.dataset.id); if (!i) return dlg.close();
  f.querySelector('.stk').innerHTML = h`${diaS(i.price)} ${per(i)}`.s;
  const st = stufe(i); if (st) f.querySelectorAll('.stufe .dia').forEach((e, n) => { e.outerHTML = dia(i.price + st.ps[n]).s; });
  sumUp(f.qty);
}
async function loadItems() {
  const r = await call('items', { p_since: S.rev }), ids = []; S.neuerPreis = r.items.filter(i => S.items.has(i.id) && S.items.get(i.id).price !== i.price).map(i => i.id);
  for (const i of r.items) { ids.push(i.id); if (i.gone) S.items.delete(i.id); else S.items.set(i.id, i); }
  S.rev = r.rev; order = null;
  for (const k of [...S.cart.keys()]) if (!S.items.has(teile(k).id)) S.cart.delete(k);
  kvSet(cacheKey(), { rev: S.rev, items: [...S.items.values()] });
  return ids;
}
const cacheKey = () => `items:${demo ? 'demo' : 'live'}:${S.st.me.role}:${S.st.me.name}`;
// Der Browser bremst Seiten, die hinter einem Spiel liegen. Ein Worker zählt trotzdem genau weiter, damit das Team neue Bestellungen gleich hört
let wecker, pollN = 0;
try { wecker = new Worker(URL.createObjectURL(new Blob(['onmessage = e => setTimeout(() => postMessage(e.data.n), e.data.ms)'], { type: 'text/javascript' }))); wecker.onmessage = e => { if (e.data === pollN) holen(); }; wecker.onerror = () => { wecker = null; poll(); }; } catch { }
async function holen() { try { if (S.token) await sync(); } catch (e) { if (e.message === 'SESSION') return fail(e); console.warn(e.message); } if (S.token) poll(); }
function poll() { clearTimeout(pollT); const n = ++pollN, ms = !document.hidden ? 3000 : team() ? 8000 : 40000; if (wecker) wecker.postMessage({ n, ms }); else pollT = setTimeout(holen, ms); }
navigator.locks?.request('duso-wach', { mode: 'shared' }, () => new Promise(() => {})).catch(() => {});   // so legt der Browser die Seite nicht schlafen
// Gibt es online eine neue Version, lädt sich die Seite von allein neu. Nicht, solange jemand etwas eintippt oder ein Fenster offen ist.
async function update() {
  try {
    const { v } = await fetch('version.json?' + Date.now(), { cache: 'no-store' }).then(r => r.json()), da = document.documentElement.dataset.v;
    if (!v || !da || v === da || document.hidden || !document.hasFocus() || dlg.open || [...app.querySelectorAll('input:not([type=search]),textarea')].some(e => e === document.activeElement || e.id && e.value !== e.defaultValue)) return;
    if (Date.now() - (sessionStorage.getItem('duso.update') || 0) < 60000) return; // nie in einer Schleife neu laden
    sessionStorage.setItem('duso.update', Date.now());
    updateBild(); await Promise.all([fetch(location.pathname, { cache: 'reload' }), new Promise(r => setTimeout(r, 1200))]); location.reload();
  } catch { /* offline: beim nächsten Mal */ }
}
// Bild, das beim Update da ist: vor dem Neuladen und danach, bis der Shop wieder steht
function updateBild(weg) {
  const e = document.createElement('div'); e.className = 'update' + (weg ? ' danach' : ''); e.setAttribute('role', 'status');
  e.innerHTML = '<div><img src="logo.svg" alt=""><b>Neues Update!</b><p>Der Shop wird gerade besser gemacht.</p><span class="balken"><i></i></span></div>';
  document.body.append(e); return e;
}
const nachUpdate = Date.now() - (sessionStorage.getItem('duso.update') || 0) < 15000 && !sessionStorage.getItem('duso.gezeigt') && updateBild(true);
sessionStorage.removeItem('duso.gezeigt');
setInterval(update, 60000); document.addEventListener('visibilitychange', update); setTimeout(update, 1500);
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.st) sync().catch(fail).finally(poll); });
async function enter() {
  S.st = await call('state');
  const c = await kvGet(cacheKey());
  if (c && c.rev <= S.st.settings.items_rev) { S.rev = c.rev; S.items = new Map(c.items.map(i => [i.id, i])); }
  await loadItems();
  if (prices() && !S.items.size) await importCatalog(m => { app.innerHTML = h`<p class="laden">${m}</p>`.s; });
  paint(); poll();
}
async function importCatalog(say) {
  const rows = await (await fetch('katalog/items.json', { cache: 'no-cache' })).json(); let n = 0;
  for (let i = 0; i < rows.length; i += 1000) { say(`Items werden eingeladen … ${num(i)} von ${num(rows.length)}`); n += await call('import', { p_rows: rows.slice(i, i + 1000) }); }
  await sync(); return n;
}

/* ---------- Regeln ---------- */
const REGELN = ['Wer bestellt, muss auch bezahlen.', 'Es gibt keine Rückerstattung.', 'Stornieren geht nur, bis deine Bestellung vorbereitet wird.', 'Niemand darf den Shop kopieren.', 'Niemand darf genauso viele Sachen verkaufen wie Duso Express.'];
const regeln = () => h`<ol class="regeln">${REGELN.map(r => h`<li>${r}</li>`)}</ol>`;

/* ---------- Menü, Dia-Regen, Hintergrund ---------- */
function menu() {
  openDlg(h`<div class="dlg">${top(S.st.me.name)}
    <button class="btn leer" data-act="regeln">Regeln</button><button class="btn rot" data-act="logout">Ausloggen</button></div>`);
}
function regen() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = document.createElement('div'); r.className = 'regen'; r.setAttribute('aria-hidden', 'true');
  r.innerHTML = Array.from({ length: 34 }, () => `<b style="left:${Math.random() * 100}%;font-size:${18 + Math.random() * 30}px;animation-delay:${Math.random() * .9}s;animation-duration:${1.4 + Math.random() * 1.2}s">${DI.s}</b>`).join('');
  document.body.append(r); setTimeout(() => r.remove(), 3800);
}
// Grüne Pixel-Wiese als Hintergrund, selbst gewürfelt
(() => {
  const n = 32, c = document.createElement('canvas'); c.width = c.height = n * 8; const g = c.getContext('2d'); let s = 7;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { g.fillStyle = ['#12482f', '#14502f', '#114429', '#165635', '#134c31'][Math.floor(rnd() * 5)]; g.fillRect(x * 8, y * 8, 8, 8); }
  document.documentElement.style.setProperty('--wiese', `url(${c.toDataURL()})`);
})();

/* ---------- Rahmen ---------- */
const VIEWS = () => [['shop', 'Shop'], ['da', 'Auf Lager'], ['sell', 'Verkaufen'], ['orders', 'Bestellungen'], ...(prices() ? [['manage', 'Sortiment']] : []), ...(chef() ? [['people', 'Leute']] : [])];
function headHtml() {
  const s = S.st, un = s.orders.filter(o => o.unread).length, rq = s.requests?.length || 0;
  document.title = (un + rq ? `(${un + rq}) ` : '') + s.settings.shop_name;
  return h`<header><div class="head"><span class="logo"><img src="logo.svg" alt="">${s.settings.shop_name}</span><nav aria-label="Bereiche">${VIEWS().map(([k, t]) => h`<button data-act="go" data-v="${k}" ${(nurDa() ? 'da' : S.view) === k ? new Raw('aria-current="page"') : ''}>${t}${k === 'orders' && un ? h`<span class="badge">${un}</span>` : k === 'people' && rq ? h`<span class="badge">${rq}</span>` : ''}</button>`)}</nav>
    <div class="wer">${sprachwahl()}<button class="btn alt ich" data-act="menu" aria-haspopup="dialog">${kopf(s.me.name)}${s.me.name}</button></div></div></header>
    ${demo && DEMO}${!s.settings.is_open && (S.view === 'shop' ? zuHtml() : h`<p class="hinweis zu">Der Shop hat gerade zu.</p>`)}${oben()}`;
}
const sprachwahl = () => h`<div class="sprache" role="group" aria-label="Sprache">${[['de', 'Deutsch'], ['en', 'English']].map(([l, t]) => h`<button type="button" data-act="sprache" data-l="${l}" aria-label="${t}" title="${t}" aria-pressed="${String((l === 'en') === EN)}">${l.toUpperCase()}</button>`)}</div>`;
const zuHtml = () => h`<section class="nacht"><span class="lampe">${pic({ icon: 'minecraft:lantern' })}</span><div class="schild"><h2>Geschlossen</h2><p>Wir füllen gerade die Truhen auf.</p></div><span class="lampe">${pic({ icon: 'minecraft:lantern' })}</span><p class="unter">Schau dich ruhig um.</p></section>`;
// Streifen oben: Kunden sehen ihre laufende Bestellung, das Team sieht neue Bestellungen
function oben() {
  if (S.view === 'orders') return '';
  const l = S.st.orders.filter(o => !done(o));
  if (team()) return neuBanner();
  return l.slice(0, 2).map(o => h`<button class="streifen" data-act="order" data-id="${o.id}"><span>${vk(o) ? 'Verkauf' : 'Bestellung'} ${nr(o)}</span><b>${label(o)}</b>${!vk(o) && h`<span>Lieferzeit: ${o.eta || 'noch offen'}</span>`}</button>`);
}
// Neue Bestellungen: großes Banner auf jeder Seite, bis das Team sie annimmt
function neuBanner() {
  const l = team() ? S.st.orders.filter(o => o.status === 'neu').sort((a, b) => a.id - b.id) : []; if (!l.length) return '';
  const o = l[0];
  return h`<button class="neu-da" data-act="order" data-id="${o.id}">${kopf(o.customer)}<span class="was-neu"><b>${l.length === 1 ? vk(o) ? 'Neuer Verkauf' : 'Neue Bestellung' : `${l.length} neue Bestellungen`}</b><small>${o.customer}: ${o.lines.slice(0, 2).map(x => `${num(x.qty * x.amount)}× ${x.name}`).join(', ')}${o.lines.length > 2 ? ` +${o.lines.length - 2}` : ''}</small></span>${diaS(wert(o))}<span class="btn">Ansehen</span></button>`;
}
function head() { const e = $('#head'); if (e) { e.innerHTML = headHtml().s; hydrate(e); } }
function paint() {
  const keep = [...app.querySelectorAll('input[id],textarea[id]')].map(e => [e.id, e.value, e === document.activeElement]);
  const chatS = $('.chat'), bottom = !chatS || chatS.scrollTop + chatS.clientHeight > chatS.scrollHeight - 30, top = chatS?.scrollTop;
  if (S.view === 'manage' && !prices() || S.view === 'people' && !chef()) S.view = 'shop';
  const v = { shop: shopView, sell: shopView, manage: shopView, orders: ordersView, people: peopleView }[S.view];
  app.innerHTML = h`<div id="head">${headHtml()}</div><main>${v()}</main>`.s;
  for (const [id, val, foc] of keep) { const e = document.getElementById(id); if (!e || e.dataset.keep === undefined) continue; e.value = val; if (foc) e.focus(); }
  const c = $('.chat'); if (c) c.scrollTop = bottom ? c.scrollHeight : top;
  app.querySelectorAll('.anfrage .chat').forEach(e => { e.scrollTop = e.scrollHeight; });
  if (['shop', 'sell', 'manage'].includes(S.view)) fillGrid(true);
  hydrate(app); cart();
}

/* ---------- Shop & Sortiment ---------- */
const VAN = ['Steine & Erde', 'Holz', 'Farbige Blöcke', 'Deko', 'Pflanzen', 'Erze & Material', 'Werkzeug & Kampf', 'Essen', 'Redstone', 'Tränke, Platten & Sammeln', 'Spawn-Eier'];
let order = null;
const live = i => S.view === 'manage' || i.visible && (S.view !== 'sell' || i.buy != null);
const fuer = i => i.buy_n > 1 ? `für ${num(i.buy_n)} Stück` : 'pro Stück';
function catList() {
  const m = new Map(); for (const i of S.items.values()) if (live(i)) m.set(i.category, (m.get(i.category) || 0) + 1);
  const van = VAN.filter(c => m.has(c)), rest = [...m.keys()].filter(c => !VAN.includes(c)).sort((a, b) => a.localeCompare(b));
  const all = [...m.values()].reduce((a, b) => a + b, 0);
  return { m, van, mods: rest, all };
}
function catsHtml() {
  const c = catList(), b = k => h`<button data-act="cat" data-c="${k}" aria-pressed="${String(S.cat === k)}">${k || 'Alles'}<span>${num(k ? c.m.get(k) : c.all)}</span></button>`;
  return h`${b('')}<h3>Minecraft</h3>${c.van.map(b)}${c.mods.length ? h`<h3>Unsere Mods</h3>${c.mods.map(b)}` : ''}`;
}
function counts() { const e = $('.cats'); if (e) e.innerHTML = catsHtml().s; }
// Sortiment hat vier Listen: 0 Preise, 1 Auf Lager, 2 Ausverkauft, 3 Ankauf (was Leute an den Shop verkaufen können)
const jePreis = i => S.view === 'sell' ? i.buy / i.buy_n : i.price / i.amount;
const nurDa = () => S.view === 'shop' && S.da;   // Kunden: nur zeigen, was gerade auf Lager ist
const lagerAn = () => S.view === 'manage' && S.lager > 0;
const inListe = i => S.lager === 2 ? i.stock === 0 : S.lager === 3 ? !!S.q.trim() || i.buy != null : !!S.q.trim() || i.stock > 0;
function shopView() {
  const man = S.view === 'manage', c = catList();
  const opt = (v, t, cur) => h`<option value="${v}" ${v === cur ? new Raw('selected') : ''}>${t}</option>`;
  return h`<div class="shop"><div class="cats" role="group" aria-label="Kategorien">${catsHtml()}</div><section>
    ${man && h`<div class="reiter">${['Preise', 'Auf Lager', 'Ausverkauft', 'Ankauf'].map((t, v) => h`<button data-act="lager" data-n="${v}" aria-pressed="${String(S.lager === v)}">${t}${v === 2 && h` <span id="aus-n"></span>`}</button>`)}</div>`}
    <div class="suche"><input autocomplete="off" type="search" id="q" placeholder="${lagerAn() && S.lager === 1 ? 'Item suchen und Menge eintragen' : lagerAn() && S.lager === 3 ? 'Item suchen und Dias eintragen' : 'Item suchen'}" aria-label="Item suchen" value="${S.q}">
      <select class="cats-m" data-ch="cat" aria-label="Kategorie">${opt('', 'Alles', S.cat)}<optgroup label="Minecraft">${c.van.map(k => opt(k, k, S.cat))}</optgroup><optgroup label="Unsere Mods">${c.mods.map(k => opt(k, k, S.cat))}</optgroup></select></div>
    ${lagerAn() && h`<div class="tools">${S.lager === 1 && h`<select data-ch="lsort" aria-label="Reihenfolge">${[['viel', 'Meiste zuerst'], ['wenig', 'Wenigste zuerst'], ['name', 'Von A bis Z']].map(([v, t]) => opt(v, t, S.lsort))}</select>`}<span class="soft" id="lager-n"></span></div>`}${lagerAn() && S.lager === 2 && h`<div id="alles-weg"></div>`}
    ${man && !S.lager && h`<div class="tools"><select data-ch="only" aria-label="Filter">${[['', 'Alle Items'], ['shown', 'Im Shop'], ['hidden', 'Nicht im Shop']].map(([v, t]) => opt(v, t, S.only))}</select><select data-ch="sort" aria-label="Reihenfolge">${[['', 'Normale Reihenfolge'], ['teuer', 'Teuerste zuerst'], ['billig', 'Günstigste zuerst'], ['neu', 'Zuletzt geändert']].map(([v, t]) => opt(v, t, S.sort))}</select></div>`}
    ${!man && h`<div class="tools"><select data-ch="nach" aria-label="Reihenfolge">${[['', 'Normale Reihenfolge'], ['billig', 'Günstigste zuerst'], ['teuer', 'Teuerste zuerst'], ['name', 'Von A bis Z']].map(([v, t]) => opt(v, t, S.nach))}</select></div><div id="oben"></div>`}<div class="${lagerAn() ? 'liste' : 'grid'}" id="grid"></div><div id="mehr"></div></section></div>`;
}
const fold = s => s.toLowerCase().replaceAll('ß', 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function filtered() {
  if (order) return order;
  const q = fold(S.q.trim()).split(/\s+/).filter(Boolean);
  order = [...S.items.values()].filter(i => live(i) && (!lagerAn() || inListe(i)) && (!nurDa() || i.stock > 0) && (!S.cat || i.category === S.cat) && (S.only !== 'hidden' || !i.visible) && (S.only !== 'shown' || i.visible) && (!q.length || (t => q.every(w => t.includes(w)))(fold((EN ? nm(i) + ' ' : '') + i.name + ' ' + i.icon.slice(0, 80).replaceAll('_', ' ') + ' ' + i.category))));
  const rank = i => { const k = VAN.indexOf(i.category); return k < 0 ? 99 : k; };
  const erst = new Map(); for (const i of S.items.values()) if (!(erst.get(i.icon) < i.id)) erst.set(i.icon, i.id);   // gleiche Bilder (z. B. alle Bockshörner) stehen zusammen
  order.sort((a, b) => rank(a) - rank(b) || erst.get(a.icon) - erst.get(b.icon) || a.id - b.id);
  if (q.length) { const n = q.join(' '), sc = i => { const f = fold(nm(i)); return f === n ? 0 : f.startsWith(n) ? 1 : f.includes(n) ? 2 : 3; }; order.sort((a, b) => sc(a) - sc(b)); }
  if (lagerAn()) { if (S.lager === 2 || !q.length) order.sort(S.lager > 1 || S.lsort === 'name' ? (a, b) => nm(a).localeCompare(nm(b)) : S.lsort === 'wenig' ? (a, b) => a.stock - b.stock : (a, b) => b.stock - a.stock); }
  else if (S.view !== 'manage') { if (S.nach) order.sort(S.nach === 'name' ? (a, b) => nm(a).localeCompare(nm(b)) : S.nach === 'teuer' ? (a, b) => jePreis(b) - jePreis(a) : (a, b) => jePreis(a) - jePreis(b)); }
  else if (S.sort) order.sort(S.sort === 'teuer' ? (a, b) => b.price - a.price : S.sort === 'billig' ? (a, b) => a.price - b.price : (a, b) => (b.changed || '').localeCompare(a.changed || ''));
  return order;
}
const lagerZahl = () => {
  const a = [...S.items.values()].filter(i => live(i) && i.stock != null), l = a.filter(i => i.stock > 0), aus = a.length - l.length, n = $('#aus-n'), e = $('#lager-n');
  if (n) n.textContent = aus ? num(aus) : '';
  if (e) e.textContent = S.lager === 1 && l.length ? `${num(l.length)} ${l.length === 1 ? 'Item' : 'Items'}, zusammen ${num(l.reduce((x, i) => x + i.stock, 0))} Stück` : S.lager === 2 && aus ? 'Neue Menge eintragen, dann ist es wieder auf Lager.' : '';
};
// Ändert sich der Bestand, wandern Items von selbst in die richtige Liste
function lagerNeu() {
  lagerZahl(); const g = $('#grid'); if (!(lagerAn() || S.view === 'sell') || !g || g.contains(document.activeElement)) return;
  order = null; const l = filtered(), da = [...g.children].map(x => +x.dataset.id);
  if (l.length < da.length || l.slice(0, da.length).some((i, k) => i.id !== da[k]) || (l.length > da.length && da.length < 90)) fillGrid(true);
}
const jaNein = k => h`<span class="row push"><button type="button" class="btn rot" data-act="lraus" data-k="${k}">Ja</button><button type="button" class="btn leer" data-act="lweg" data-k="">Nein</button></span>`;
const ankaufHtml = i => S.wegL === String(i.id) && i.buy != null ? h`<article class="item zeile frage" data-id="${i.id}"><div class="slot">${pic(i)}</div><div class="row" style="grid-column:2/-1"><b>${i.name} nicht mehr ankaufen?</b>${jaNein(i.id)}</div></article>` : h`<article class="item zeile ankauf" data-id="${i.id}"><div class="slot">${pic(i)}</div><div class="name">${i.name}<small>${i.buy == null ? 'Kaufen wir nicht an' : !i.visible ? 'Nicht im Shop, deshalb nicht sichtbar' : i.category}</small></div>
    <div class="bekommt"><label>${DI}<input autocomplete="off" type="number" inputmode="numeric" min="1" max="1000000" value="${i.buy ?? ''}" placeholder="–" data-ch="buy" data-id="${i.id}" aria-label="So viele Dias gibt es für ${i.name}"></label><label>für<input autocomplete="off" type="number" inputmode="numeric" min="1" max="100000" value="${i.buy_n ?? 1}" data-ch="buy" data-n data-id="${i.id}" aria-label="Für wie viele Stück ${i.name}">Stück</label></div><span class="raus">${i.buy != null && h`<button type="button" data-act="lweg" data-k="${i.id}" aria-label="${i.name} löschen" title="Löschen">${MUELL}</button>`}</span></article>`;
const sellHtml = i => h`<article class="item" data-id="${i.id}" data-act="sell"><button class="slot" data-act="sell" data-id="${i.id}" aria-label="${i.name} verkaufen">${pic(i)}</button><div class="name">${i.name}<small>Du bekommst ${fuer(i)}</small></div><div class="preis"><span>${dia(i.buy)}</span></div></article>`;
function sellItem(i) {
  openDlg(h`<form autocomplete="off" class="dlg" data-form="sell" data-id="${i.id}" data-p="${i.buy}" data-n="${i.buy_n}">${top(`${i.name} verkaufen`)}<div class="row" style="flex-wrap:nowrap;align-items:start;gap:1.2rem"><div class="slot" style="width:130px">${pic(i)}</div><div class="stack" style="gap:.4rem"><p class="soft">Du bekommst</p><p class="stk">${dia(i.buy)} ${fuer(i)}</p></div></div>
    <fieldset class="wieviel"><legend>${i.buy_n > 1 ? `Wie viele Pakete zu je ${num(i.buy_n)} Stück?` : 'Wie viele Stück?'}</legend>
      <div class="fest">${[1, 16, 32, 64].map(x => h`<button type="button" data-act="setz" data-n="${x}" aria-pressed="${String(x === 1)}">${x}</button>`)}</div>
      <div class="stell"><button type="button" data-act="mehr" data-n="-1" aria-label="Eins weniger">−</button><input autocomplete="off" name="qty" type="number" inputmode="numeric" min="1" max="9999" value="1" required data-ch="sum" class="gross" aria-label="Eigene Zahl"><button type="button" data-act="mehr" data-n="1" aria-label="Eins mehr">+</button><button type="button" data-act="mehr" data-n="64" aria-label="64 mehr">+64</button></div></fieldset>
    <label class="f">Nachricht (wenn du willst)<textarea autocomplete="off" name="note" maxlength="500"></textarea></label>
    <p class="err" role="alert"></p><div class="row"><span style="font-size:1.4rem" id="sum">${diaS(i.buy)}</span><button class="btn push" ${S.st.settings.is_open ? '' : new Raw('disabled')}>${S.st.settings.is_open ? 'Verkaufen' : 'Shop hat zu'}</button></div></form>`);
}
const lagerHtml = i => S.wegL === String(i.id) && i.stock != null ? h`<article class="item zeile frage" data-id="${i.id}"><div class="slot">${pic(i)}</div><div class="row" style="grid-column:2/-1"><b>${i.name} aus dem Lager löschen?</b>${jaNein(i.id)}</div></article>` : h`<article class="item zeile ${i.stock === 0 ? 'leer-lager' : ''} mit-muell" data-id="${i.id}"><div class="slot">${pic(i)}</div><div class="name">${i.name}<small>${i.stock == null ? 'Noch nichts eingetragen' : i.stock === 0 ? 'Ausverkauft' : i.category}</small></div>
    <label class="lager">Lager<input autocomplete="off" type="number" inputmode="numeric" min="0" max="1000000" value="${i.stock ?? ''}" placeholder="–" data-ch="stock" data-id="${i.id}" aria-label="Auf Lager: ${i.name}"></label>${i.stock != null && h`<span class="raus"><button type="button" data-act="lweg" data-k="${i.id}" aria-label="${i.name} löschen" title="Löschen">${MUELL}</button></span>`}</article>`;
const allesWeg = () => { const e = $('#alles-weg'); if (e) e.innerHTML = !order?.length ? '' : (S.wegL === '*' ? h`<div class="row frage alles"><b>Wirklich ${order.length === 1 ? '1 Item' : `alle ${num(order.length)} Items`} aus dem Lager löschen?</b>${jaNein('*')}</div>` : h`<button type="button" class="muell" data-act="lweg" data-k="*">${MUELL} Alles löschen</button>`).s; };
function tileHtml(i) {
  if (nurDa() && prices() && S.wegL === String(i.id)) return h`<article class="item frage" data-id="${i.id}"><div class="slot">${pic(i)}</div><b>${i.name} aus dem Lager löschen?</b>${jaNein(i.id)}</article>`;
  if (S.view === 'sell') return sellHtml(i);
  if (lagerAn()) return S.lager === 3 ? ankaufHtml(i) : lagerHtml(i);
  const out = i.stock === 0, man = S.view === 'manage', im = [...S.cart].reduce((a, [k, q]) => a + (teile(k).id === i.id ? q : 0), 0);
  return h`<article class="item ${!man && drin(i.id) ? 'drin' : ''} ${!i.visible ? 'weg' : ''}" data-id="${i.id}" ${man ? '' : new Raw('data-act="show"')}><button class="slot" data-act="${man ? 'edit' : 'show'}" data-id="${i.id}" aria-label="${i.name} ansehen">${pic(i)}</button>${nurDa() && prices() && h`<button type="button" class="weg-knopf" data-act="lweg" data-k="${i.id}" aria-label="${i.name} aus dem Lager löschen" title="Aus dem Lager löschen">${MUELL}</button>`}
    <div class="name">${i.name}<small>${per(i)}${!man && out ? ', ausverkauft' : ''}</small>${!man && i.stock > 0 && h`<small class="noch">Noch ${num(i.stock)} da</small>`}${man && i.changed && h`<small>Geändert: ${when(i.changed)}</small>`}</div>
    ${man ? h`<div class="pe">${DI}<input autocomplete="off" type="number" min="0" max="1000000" value="${i.price}" data-ch="price" data-id="${i.id}" aria-label="Preis in Dias für ${i.name}"></div><label class="lager">Lager<input autocomplete="off" type="number" inputmode="numeric" min="0" max="1000000" value="${i.stock ?? ''}" placeholder="–" data-ch="stock" data-id="${i.id}" aria-label="Auf Lager: ${i.name}"></label><label class="c sm"><input type="checkbox" data-ch="vis" data-id="${i.id}" ${i.visible ? new Raw('checked') : ''}> Im Shop zeigen</label>`
      : h`<div class="preis"><span>${diaS(cost(i, 1))}</span>${im > 0 && h`<span class="im-korb">${num(im)}× im Warenkorb</span>`}</div>`}</article>`;
}
function fillGrid(reset) {
  const g = $('#grid'); if (!g) return; const l = filtered();
  if (reset) { obenTipps(); S.shown = 0; g.innerHTML = ''; vorladen(l.slice(0, 700).map(i => i.icon)); }
  const part = l.slice(S.shown, S.shown + 90); S.shown += part.length;
  g.insertAdjacentHTML('beforeend', h`${part.map(tileHtml)}`.s); hydrate(g);
  lagerZahl(); allesWeg();
  const m = $('#mehr'); m.innerHTML = l.length ? '' : S.view === 'sell' && !S.q.trim() && !S.cat ? h`<p class="nix">Gerade kaufen wir nichts an. Schau später nochmal rein.</p>${prices() && h`<p class="nix"><button class="btn" data-act="ankauf">Items einstellen</button></p>`}`.s : S.lager === 3 && lagerAn() && !S.q.trim() ? h`<p class="nix">Noch keine Items. Such oben eins und trag ein, wie viele Dias die Leute dafür bekommen.</p>`.s : S.lager === 2 && lagerAn() && !S.q.trim() ? h`<p class="nix">Gerade ist nichts ausverkauft.</p>`.s : nurDa() && !S.q.trim() && !S.cat ? h`<p class="nix">Gerade ist nichts auf Lager. Im Shop kannst du trotzdem bestellen.</p>`.s : lagerAn() && !S.q.trim() ? h`<p class="nix">Noch nichts auf Lager. Such oben ein Item und trag ein, wie viele ihr habt.</p>`.s : h`<p class="nix">Hier gibt es nichts. Such nach etwas anderem oder nimm eine andere Kategorie.</p>`.s;
  if (S.shown < l.length) more.observe(m); else more.unobserve(m);
}
const more = new IntersectionObserver(e => { if (e[0].isIntersecting) { more.unobserve(e[0].target); fillGrid(); } }, { rootMargin: '700px' });
function tile(id) {
  const e = document.querySelector(`.item[data-id="${id}"]`); if (!e || e.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
  const i = S.items.get(id); if (!i || !live(i) || nurDa() && !(i.stock > 0)) return e.remove();
  e.outerHTML = tileHtml(i).s; hydrate($('#grid'));
}

function openDlg(html) { dlg.innerHTML = html.s; if (!dlg.open) dlg.showModal(); hydrate(dlg); }
const top = t => h`<div class="dlg-top"><h2>${t}</h2><button type="button" class="zu-x" data-act="close" aria-label="Schließen">×</button></div>`;
let wahl = {};
const eBtns = (l, fest) => l.map(x => h`<div class="vz"><span>${x.n}<small>${dia(fest ?? x.p)} ${x.max > 1 && fest == null ? 'pro Stufe' : ''}</small><small class="zu" data-zu="${x.k}" hidden></small></span><span class="stufen">${Array.from({ length: x.max }, (_, n) => h`<button type="button" data-act="ench" data-k="${x.k}" data-l="${n + 1}" aria-pressed="${String(wahl[x.k] === n + 1)}" aria-label="${x.n} ${ROM[n + 1]}">${x.max > 1 ? ROM[n + 1] : 'Ja'}</button>`)}</span></div>`);
// Verzauberte Bücher: jedes Buch bekommt seine eigene Verzauberung. buecher = schon ausgesuchte, null = kein Buch
let buecher = null;
function vzNeu() {
  // Was im Spiel nicht zusammengeht, ist gesperrt, bis man das andere wieder abwählt
  const gegen = Object.fromEntries(ench().map(y => [y.k, ench().find(z => z.k !== y.k && wahl[z.k] && z.x.some(g => y.x.includes(g)))]));
  for (const b of dlg.querySelectorAll('[data-act=ench]')) { b.setAttribute('aria-pressed', String(wahl[b.dataset.k] === +b.dataset.l)); b.disabled = !!gegen[b.dataset.k]; }
  for (const e of dlg.querySelectorAll('[data-zu]')) { const g = gegen[e.dataset.zu]; e.hidden = !g; e.textContent = g ? `Geht nicht mit ${g.n}` : ''; }
}
const buchZahl = l => { const m = new Map(); for (const e of l) { const t = eText(e); m.set(t, (m.get(t) || 0) + 1); } return [...m]; };
function buchNeu() {
  const f = dlg.querySelector('form'), i = S.items.get(+f.dataset.id), n = Math.max(1, Math.floor(+f.qty.value || 1)), k = buecher.length;
  $('#vz-titel').textContent = n > 1 ? `Buch ${k + 1} von ${n}` : 'Verzauberungen (kosten extra pro Stück)';
  f.querySelector('.wieviel').hidden = k > 0; $('#buch-zurueck').hidden = !k; $('#buch-rest').hidden = k + 1 >= n;
  $('#add-knopf').textContent = k + 1 < n ? 'Weiter' : 'In den Warenkorb';
  $('#buch-liste').innerHTML = k ? h`<b>Schon ausgesucht</b>${buchZahl(buecher).map(([t, c]) => h`<span>${c}× ${t}</span>`)}`.s : '';
  $('#sum').innerHTML = diaS([...buecher, wahl].reduce((a, e) => a + cost(i, 1, e), 0)).s;
}
function buchDazu(alle) {
  const f = dlg.querySelector('form'), id = +f.dataset.id, n = Math.max(1, Math.floor(+f.qty.value || 1));
  if (!Object.keys(wahl).length) throw new Error('Such dir erst eine Verzauberung aus.');
  const l = [...buecher, ...Array(alle ? n - buecher.length : 1).fill(wahl)];
  if (l.length < n) { buecher = l; wahl = {}; vzNeu(); buchNeu(); dlg.scrollTop = 0; dlg.querySelector('.vzs').scrollTop = 0; return; }
  const m = new Map(); for (const e of l) { const k = ckey(id, e); m.set(k, (m.get(k) || 0) + 1); }
  if (new Set([...S.cart.keys(), ...m.keys()]).size > 60) throw new Error('Dein Warenkorb ist voll. Bestell erst mal das hier.');
  for (const [k, q] of m) menge(k, (S.cart.get(k) || 0) + q);
  dlg.close(); tile(id);
}
function showItem(i) {
  buecher = i.icon === 'minecraft:enchanted_book' ? [] : null;
  wahl = start(i); const st = stufe(i), vz = passt(i).filter(x => !x.ps), max = Math.min(9999, i.stock ?? 9999), n = S.cart.get(String(i.id)) || 1;
  openDlg(h`<form autocomplete="off" class="dlg" data-form="add" data-id="${i.id}">${top(i.name)}<div class="row" style="flex-wrap:nowrap;align-items:start;gap:1.2rem"><div class="slot" style="width:170px">${pic(i)}</div><div class="stack" style="gap:.4rem"><p class="soft">${i.category}</p><p class="stk">${diaS(i.price)} ${per(i)}</p>${i.stock != null && h`<p>Noch ${num(i.stock)} auf Lager</p>`}</div></div>
    <fieldset class="wieviel"><legend>${i.amount > 1 ? `Wie viele Pakete zu je ${num(i.amount)} Stück?` : 'Wie viele Stück?'}</legend>
      <div class="fest">${[1, 16, 32, 64].map(x => h`<button type="button" data-act="setz" data-n="${x}" aria-pressed="${String(x === n)}" ${x > max ? new Raw('disabled') : ''}>${x}</button>`)}</div>
      <div class="stell"><button type="button" data-act="mehr" data-n="-1" aria-label="Eins weniger">−</button><input autocomplete="off" name="qty" type="number" inputmode="numeric" min="1" max="${max}" value="${n}" required data-ch="sum" class="gross" aria-label="Eigene Zahl"><button type="button" data-act="mehr" data-n="1" aria-label="Eins mehr">+</button><button type="button" data-act="mehr" data-n="64" aria-label="64 mehr">+64</button></div></fieldset>
    ${st && h`<fieldset class="wieviel"><legend>Welche Stufe?</legend><div class="fest stufe">${st.ps.map((p, n) => h`<button type="button" data-act="ench" data-k="${st.k}" data-l="${n + 1}" aria-pressed="${String(!n)}"><b>Stufe ${n + 1}</b>${dia(i.price + p)}</button>`)}</div></fieldset>`}
    ${buecher && h`<div id="buch-liste"></div>`}${vz.length > 0 && h`<fieldset class="vzs"><legend id="vz-titel">Verzauberungen (kosten extra pro Stück)</legend>${eBtns(vz, i.vz_fest)}</fieldset>`}
    <p class="err" role="alert"></p><div class="row"><span style="font-size:1.4rem" id="sum">${diaS(cost(i, n, wahl))}</span><span class="row push">${buecher && h`<button type="button" class="btn leer" id="buch-zurueck" data-act="buchzurueck" hidden>Zurück</button><button type="button" class="btn alt" id="buch-rest" data-act="buchrest" hidden>Alle übrigen genauso</button>`}<button class="btn" id="add-knopf" ${i.stock === 0 ? new Raw('disabled') : ''}>In den Warenkorb</button></span></div></form>`);
}
function editItem(i) {
  if (!i) return;
  const cats = catList();
  openDlg(h`<form autocomplete="off" class="dlg" data-form="item" data-id="${i.id}">${top(i.name)}
    <div class="slot" style="width:90px">${pic(i)}</div>
    <label class="f">Kategorie<input autocomplete="off" name="category" required maxlength="40" value="${i.category}" list="catl"><datalist id="catl">${[...cats.van, ...cats.mods].map(c => h`<option value="${c}">`)}</datalist></label>
    <div class="two"><label class="f">Preis in Dias<input autocomplete="off" name="price" type="number" min="0" max="1000000" required value="${i.price}"></label><label class="f">für wie viele Stück<input autocomplete="off" name="amount" type="number" min="1" max="100000" required value="${i.amount}"></label><label class="f">Lager<input autocomplete="off" name="stock" type="number" min="0" value="${i.stock ?? ''}" placeholder="unbegrenzt"></label></div>
    <label class="c"><input type="checkbox" name="visible" ${i.visible ? new Raw('checked') : ''}> Im Shop zeigen</label><p class="err" role="alert"></p>
    <div class="row"><button class="btn">Speichern</button><button type="button" class="btn leer push" data-act="del-item" data-id="${i.id}">Löschen</button></div></form>`);
}

/* ---------- Warenkorb & Kasse ---------- */
const lines = () => [...S.cart].map(([k, q]) => { const t = teile(k); return [S.items.get(t.id), q, k, t.e]; }).filter(([i]) => i);
const total = () => lines().reduce((a, [i, q, , e]) => a + cost(i, q, e), 0);
function cart() {
  ls.set('cart', [...S.cart]); const l = lines(), c = $('#cart');
  if (S.view !== 'shop') { c.innerHTML = ''; return; }
  if (!l.length) { c.innerHTML = ''; return; }
  const sc = c.querySelector('.korb')?.scrollLeft;
  c.innerHTML = h`<div class="cart-in"><div class="korb">${l.map(([i, q, , e]) => h`<button class="stueck ${e ? 'glanz' : ''}" data-act="checkout" title="${i.name}${e ? ': ' + eText(e) : ''}" aria-label="${q} mal ${i.name}"><span class="slot">${pic(i)}</span><b>${num(q * i.amount)}</b></button>`)}</div><div class="cart-sum">${diaS(total())}</div><button class="btn" data-act="checkout">Zur Kasse</button></div>`.s;
  if (sc) c.querySelector('.korb').scrollLeft = sc; hydrate(c);
}
function menge(k, q) {
  k = String(k); const i = S.items.get(teile(k).id); q = Math.floor(q || 0);
  if (q < 0 || q > 9999) throw new Error('Gib eine Zahl von 1 bis 9999 ein.');
  if (i.stock != null && q > i.stock) throw new Error(`Von "${i.name}" sind nur noch ${i.stock} da.`);
  if (q && !S.cart.has(k) && S.cart.size >= 60) throw new Error('Dein Warenkorb ist voll. Bestell erst mal das hier.');
  if (q) { S.cart.set(k, q); ton.play('pop'); } else S.cart.delete(k);
  cart();
}
const MUELL = new Raw('<svg viewBox="0 0 16 16" width="22" height="22" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path d="M6 1h4v1h4v2H2V2h4zM3 5h10v10H3zm2 2v6h1V7zm2.5 0v6h1V7zM10 7v6h1V7z" fill-rule="evenodd"/></svg>');
const coLines = () => h`<table class="lines">${lines().map(([i, q, k, e]) => S.weg === k ? h`<tr class="frage"><td><div class="slot">${pic(i)}</div></td><td colspan="4"><div class="row"><b>${i.name} löschen?</b><span class="row push"><button type="button" class="btn rot" data-act="raus" data-k="${k}">Ja</button><button type="button" class="btn leer" data-act="weg" data-k="">Nein</button></span></div></td></tr>` : h`<tr><td><div class="slot ${e ? 'glanz' : ''}">${pic(i)}</div></td><td>${i.name}${e && h`<div class="sm vz-text">${eText(e)}</div>`}<div class="soft sm">${dia(cost(i, 1, e))} ${per(i)}</div></td><td><input autocomplete="off" class="qty" type="number" min="0" max="${Math.min(9999, i.stock ?? 9999)}" value="${q}" data-ch="cq" data-k="${k}" aria-label="Menge ${i.name}"></td><td>${dia(cost(i, q, e))}</td><td class="raus"><button type="button" data-act="weg" data-k="${k}" aria-label="${i.name} löschen" title="Löschen">${MUELL}</button></td></tr>`)}</table>${S.weg === '*' ? h`<div class="row frage alles"><b>Wirklich alles löschen?</b><span class="row push"><button type="button" class="btn rot" data-act="raus" data-k="*">Ja</button><button type="button" class="btn leer" data-act="weg" data-k="">Nein</button></span></div>` : h`<button type="button" class="muell" data-act="weg" data-k="*">${MUELL}Alles löschen</button>`}`;
// "Das könnte dir auch gefallen": erst was dazu passt, dann Ähnliches aus der gleichen Kategorie
const DAZU = [[/elytra/, ['minecraft:firework_rocket', 'minecraft:shulker_box', 'minecraft:totem_of_undying']], [/(^|:)(bow|crossbow)$/, ['minecraft:arrow', 'minecraft:shield']], [/_(sword|axe|helmet|chestplate|leggings|boots)$|mace|trident/, ['minecraft:shield', 'minecraft:totem_of_undying', 'minecraft:golden_apple', 'minecraft:enchanted_book']], [/_pickaxe$|_shovel$/, ['minecraft:torch', 'minecraft:shulker_box', 'sophisticatedbackpacks:backpack']], [/^create/, ['create:wrench', 'create:goggles', 'create:cogwheel', 'create:shaft', 'create:andesite_alloy']], [/^sophisticated/, ['sophisticatedbackpacks:magnet_upgrade', 'sophisticatedbackpacks:stack_upgrade_tier_1']], [/^farmersdelight/, ['farmersdelight:cooking_pot', 'farmersdelight:hamburger', 'minecraft:golden_carrot']], [/end_crystal|dragon|chorus/, ['minecraft:ender_pearl', 'minecraft:elytra', 'minecraft:shulker_box']], [/beacon|netherite/, ['minecraft:iron_block', 'minecraft:netherite_upgrade_smithing_template', 'minecraft:golden_apple']], [/./, ['minecraft:shulker_box', 'minecraft:firework_rocket', 'minecraft:golden_carrot', 'create:wrench']]];
// Was jemand oft kauft, bestimmt die Vorschläge. Gezeigt wird nur, was die Person noch nicht gekauft hat.
function oft() {
  const m = new Map();
  for (const o of S.st.orders) {
    if (vk(o) || o.status === 'storniert' || team() && o.customer !== S.st.me.name) continue;
    for (const id of new Set(o.lines.map(l => l.item_id))) m.set(id, (m.get(id) || 0) + 1);
  }
  return [...m].sort((a, b) => b[1] - a[1]).map(([id]) => S.items.get(id)).filter(Boolean);
}
function tipps() {
  const alt = oft(), weg = new Set(alt), all = [...S.items.values()].filter(i => i.visible && i.stock !== 0), by = new Map(all.map(i => [i.icon, i])), out = new Set();
  for (const i of new Set([...lines().map(x => x[0]), ...alt.slice(0, 6)])) {
    for (const [re, ks] of DAZU.slice(0, -1)) if (re.test(i.icon)) { const x = ks.map(k => by.get(k)).find(x => x && !out.has(x) && !weg.has(x) && !drin(x.id)); if (x) out.add(x); }
    for (const x of all.filter(x => x.category === i.category && x !== i && Math.abs(x.id - i.id) < 4 && !weg.has(x)).slice(0, 1)) out.add(x);
  }
  for (const k of DAZU.at(-1)[1]) out.add(by.get(k));
  return [...out].filter(i => i && !drin(i.id) && !weg.has(i)).slice(0, 4);
}
const tippHtml = (act = 'plus') => { const t = tipps(); return t.length ? h`<h3>Das könnte dir auch gefallen</h3><div class="tipps">${t.map(i => h`<button type="button" data-act="${act}" data-id="${i.id}" aria-label="${i.name} ${act === 'plus' ? 'dazulegen' : 'ansehen'}"><span class="slot">${pic(i)}</span><span class="tn">${i.name}</span>${dia(i.price)}</button>`)}</div>` : ''; };
const codesHtml = () => S.st.gutscheine.length > 0 && h`<div class="gutscheine">${S.st.gutscheine.map(g => h`<div><b>${g.pct} % Rabatt</b><span class="code">${g.code}</span><button type="button" class="btn" data-act="einloesen" data-code="${g.code}">Einlösen</button></div>`)}</div>`;
function obenTipps() { const e = $('#oben'); if (!e) return; e.innerHTML = S.view !== 'shop' || nurDa() || S.cat || S.nach || S.q.trim() ? '' : h`${codesHtml()}${tippHtml('show')}`.s; hydrate(e); }
function coNeu() { $('#co-lines').innerHTML = coLines().s; $('#co-tipps').innerHTML = h`${tippHtml()}`.s; hydrate(dlg); coSum(); }
// Items, die jemand selbst mitbringt, höchstens 5 verschiedene: w = 'tip' (Trinkgeld) oder 'pay' (Bezahlung im eigenen Preis)
function mitItems(w) {
  $(`#${w}-items`).innerHTML = S.mit[w].size ? h`<table class="lines">${[...S.mit[w]].map(([id, q]) => { const i = S.items.get(id); return h`<tr><td><div class="slot">${pic(i)}</div></td><td>${i?.name}</td><td><input autocomplete="off" class="qty" type="number" inputmode="numeric" min="1" max="9999" value="${q}" data-ch="miq" data-w="${w}" data-id="${id}" aria-label="Wie viele ${i?.name}"></td><td class="raus"><button type="button" data-act="miweg" data-w="${w}" data-id="${id}" aria-label="${i?.name} löschen" title="Löschen">${MUELL}</button></td></tr>`; })}</table>`.s : '';
  hydrate(dlg); coSum();
}
function mitSuche(w) {
  const q = fold($(`#${w}-q`).value.trim()), n = i => fold(nm(i));
  const l = q.length < 2 ? [] : [...S.items.values()].filter(i => i.visible && !S.mit[w].has(i.id) && n(i).includes(q)).sort((a, b) => n(b).startsWith(q) - n(a).startsWith(q) || a.name.length - b.name.length).slice(0, 4);
  $(`#${w}-treffer`).innerHTML = l.length ? h`${l.map(i => h`<button type="button" data-act="miadd" data-w="${w}" data-id="${i.id}"><div class="slot">${pic(i)}</div><span class="tn">${i.name}</span></button>`)}`.s : q.length < 2 ? '' : '<p class="soft">Nichts gefunden.</p>';
  hydrate(dlg);
}
const mitHtml = (w, t) => h`<div id="${w}-items" class="mit"></div><input type="search" id="${w}-q" data-mit="${w}" placeholder="${t}" aria-label="${t}" autocomplete="off"><div id="${w}-treffer" class="tipps mit-treffer"></div>`;
const mitListe = w => [...S.mit[w]].map(([id, qty]) => ({ id, qty }));
function checkout() {
  if (!S.cart.size) return dlg.close();
  S.mit = { tip: new Map(), pay: new Map() };
  S.weg = '';
  const s = S.st.settings;
  openDlg(h`<form autocomplete="off" class="dlg" data-form="order">${top('Deine Bestellung')}<div id="co-lines">${coLines()}</div><div id="co-tipps">${tippHtml()}</div>
    <fieldset><legend>Wie willst du es haben?</legend><div class="wahl">
      ${s.pickup_on && h`<label><input type="radio" name="delivery" value="abholung" checked data-ch="dv"><b>Abholen</b><span>${s.pickup_place || 'Den Ort sagt dir der Shop'}</span><em>Kostenlos</em></label>`}
      <label><input type="radio" name="delivery" value="koordinaten" ${s.pickup_on ? '' : new Raw('checked')} data-ch="dv"><b>Liefern lassen</b><span>Zu deinen Koordinaten</span><em>${dia(s.delivery_fee)} extra</em></label></div>
      <div class="xyz" id="co-xyz" hidden><label class="f">X<input autocomplete="off" name="x" inputmode="text" maxlength="9" placeholder="120"></label><label class="f">Y<input autocomplete="off" name="y" maxlength="5" placeholder="egal"></label><label class="f">Z<input autocomplete="off" name="z" maxlength="9" placeholder="-300"></label><label class="f">Welt<select name="dim"><option>Overworld<option>Nether<option>End</select></label></div></fieldset>
    <fieldset><legend>Preis</legend><div class="wahl">
      <label><input type="radio" name="preis" value="normal" checked data-ch="dv"><b>Normaler Preis</b><em id="co-normal"></em></label>
      <label><input type="radio" name="preis" value="eigen" data-ch="dv"><b>Eigener Preis</b><span>Dias, Items oder beides. Der Shop muss zustimmen</span></label></div>
      <div class="stack" id="co-eigen" hidden><label class="f">So viele Dias biete ich für alles<input autocomplete="off" name="offer" type="number" min="0" max="1000000" inputmode="numeric" class="gross" data-ch="tip" required disabled></label>
      <div><b>Mit Items bezahlen</b>${mitHtml('pay', 'Item suchen, das du geben willst')}</div><p class="soft sm">Sagt der Shop Nein, zahlst du den normalen Preis in Dias.</p></div></fieldset>
    <fieldset id="co-codes"><legend>Rabattcode</legend><input name="code" maxlength="20" placeholder="Code eingeben, wenn du einen hast" aria-label="Rabattcode" autocomplete="off" autocapitalize="characters" spellcheck="false" data-ch="tip"><p id="co-code" role="status"></p>
      ${S.st.gutscheine.length > 0 && h`<div class="codes">${S.st.gutscheine.map(g => h`<button type="button" data-act="code" data-code="${g.code}" aria-pressed="false"><b>${g.pct} % Rabatt</b><span>${g.code}</span></button>`)}</div>`}</fieldset>
    <fieldset class="wieviel"><legend>Trinkgeld</legend><div class="fest">${[0, 5, 10, 20, 32, 64, 100, 250].map(n => h`<button type="button" data-act="tip" data-n="${n}">${n ? dia(n) : 'Keins'}</button>`)}</div>
      <input autocomplete="off" name="tip" type="number" min="0" max="1000000" inputmode="numeric" placeholder="Andere Zahl" aria-label="Trinkgeld in Dias" data-ch="tip">${mitHtml('tip', 'Oder Items als Trinkgeld suchen')}</fieldset>
    <label class="f">Nachricht (wenn du willst)<textarea autocomplete="off" name="note" maxlength="500"></textarea></label><p class="err" role="alert"></p>
    <dl class="rechnung" id="co-sum"></dl><details class="regel-box"><summary>Beim Bestellen gelten die Regeln</summary>${regeln()}</details><div class="row"><button class="btn bestell" ${s.is_open ? '' : new Raw('disabled')}>${s.is_open ? 'Bestellen' : 'Shop hat zu'}</button></div></form>`);
  coSum();
}
// Aufgerundet, damit sich auch kleine Rabatte lohnen. Mindestens 1 Dia bleibt. Rechnet die Datenbank genauso.
// Groß und klein ist egal, und das DUSO- vorne darf fehlen
const codeAus = t => { const c = (t || '').toUpperCase().replace(/\s+/g, ''); return c && !c.startsWith('DUSO') ? 'DUSO-' + c : c; };
const rabatt = (t, p) => p ? Math.max(0, Math.min(t - 1, Math.ceil(t * p / 100))) : 0;
function coSum() {
  const f = dlg.querySelector('form'), k = f.delivery.value === 'koordinaten', eigen = f.preis.value === 'eigen', z = e => Math.max(0, Math.floor(+e.value || 0));
  const fee = k ? S.st.settings.delivery_fee : 0, code = codeAus(f.code.value), gut = S.st.gutscheine.find(g => g.code === code), rab = eigen ? 0 : rabatt(total(), gut?.pct), normal = total() - rab + fee, tip = z(f.tip), mit = eigen && (f.offer.value !== '' || S.mit.pay.size > 0);
  $('#co-codes').hidden = eigen; const cm = $('#co-code'); cm.className = gut ? 'gut' : 'soft'; cm.textContent = !code ? '' : gut ? `${gut.pct} % Rabatt, du sparst ${num(rab)} ${rab === 1 ? 'Dia' : 'Dias'}` : code.length < 11 ? '' : 'Diesen Code gibt es nicht oder er ist schon eingelöst.';
  for (const b of dlg.querySelectorAll('[data-act=code]')) b.setAttribute('aria-pressed', String(b.dataset.code === code));
  $('#co-xyz').hidden = !k; $('#co-eigen').hidden = f.offer.disabled = !eigen; f.offer.required = !S.mit.pay.size; $('#co-normal').innerHTML = dia(normal).s; f.offer.placeholder = `statt ${num(normal)}`;
  for (const b of dlg.querySelectorAll('[data-act=tip]')) b.setAttribute('aria-pressed', String(+b.dataset.n === tip));
  $('#co-sum').innerHTML = h`${mit ? h`<dt>Dein Preis für alles <span class="alt-preis">${num(normal)}</span></dt><dd>${dia(z(f.offer))}</dd>${[...S.mit.pay].map(([id, q]) => h`<dt>${S.items.get(id)?.name}</dt><dd>${num(q)}×</dd>`)}` : h`<dt>Items</dt><dd>${dia(total())}</dd>${rab > 0 && h`<dt>Rabatt</dt><dd>−${dia(rab)}</dd>`}${fee > 0 && h`<dt>Lieferung</dt><dd>${dia(fee)}</dd>`}`}${tip > 0 && h`<dt>Trinkgeld</dt><dd>${dia(tip)}</dd>`}${[...S.mit.tip].map(([id, q]) => h`<dt>Trinkgeld: ${S.items.get(id)?.name}</dt><dd>${num(q)}×</dd>`)}<dt class="ges">${mit ? 'Zusammen, wenn der Shop zustimmt' : 'Zusammen'}</dt><dd class="ges">${diaS((mit ? z(f.offer) : normal) + tip)}</dd>`.s;
}

/* ---------- Bestellungen ---------- */
const vk = o => o.kind === 'verkauf';
const label = o => vk(o) ? { neu: 'Angeboten', angenommen: 'Angenommen', geliefert: 'Bezahlt', storniert: 'Storniert' }[o.status] : o.status === 'unterwegs' && o.delivery === 'abholung' ? 'Liegt zum Abholen bereit' : o.status === 'geliefert' && o.delivery === 'abholung' ? 'Abgeholt' : { neu: 'Neue Bestellung', angenommen: 'Angenommen', vorbereitung: 'Wird gerade vorbereitet', unterwegs: 'Wird gerade versendet', geliefert: 'Angekommen', storniert: 'Storniert' }[o.status];
const when = t => new Date(t).toLocaleString(LOC, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
// Nummern fangen jeden Tag wieder bei 1 an
const tagVon = t => { const d = new Date(t), h = new Date(), g = new Date(); g.setDate(h.getDate() - 1); return d.toDateString() === h.toDateString() ? 'heute' : d.toDateString() === g.toDateString() ? 'gestern' : d.toLocaleDateString(LOC, { day: '2-digit', month: '2-digit' }); };
const Tag = o => { const t = tagVon(o.created_at); return t[0].toUpperCase() + t.slice(1); };
const nr = o => o.day_no ? `Nr. ${o.day_no}` : Tag(o);   // offene haben ihren Platz in der Reihe, fertige nur den Tag
const done = o => ['geliefert', 'storniert'].includes(o.status);
const wert = o => o.price + (o.tip || 0);
function ordersView() {
  const wahl = (n, cur, l, t) => h`<select data-ch="${n}" aria-label="${t}">${l.map(([v, x]) => h`<option value="${v}" ${cur === v ? new Raw('selected') : ''}>${x}</option>`)}</select>`;
  const all = S.st.orders, o = all.find(x => x.id === S.order), st = chef() && S.st.stats;
  const nach = (l, alt) => l.sort((a, b) => S.boardSort === 'teuer' ? wert(b) - wert(a) || a.id - b.id : S.boardSort === 'billig' ? wert(a) - wert(b) || a.id - b.id : alt ? b.id - a.id : a.id - b.id);
  // Neue stehen immer ganz oben, fertige darunter, damit nichts versteckt ist
  const offen = nach(all.filter(x => !done(x))), neu = offen.filter(x => x.status === 'neu'), fertig = nach(all.filter(x => done(x)), true), viel = S.fertigAlle ? fertig.length : 15;
  const zug = x => h`<button class="zug ${x.status === 'neu' ? 'ganz-neu' : done(x) ? 'vorbei' : ''}" data-act="order" data-id="${x.id}" aria-current="${String(x.id === S.order)}">${team() ? kopf(x.customer) : h`<span class="nr">${x.day_no || ''}</span>`}<span class="was">${team() ? x.customer : x.lines.slice(0, 2).map(i => i.name).join(', ') + (x.lines.length > 2 ? ` +${x.lines.length - 2}` : '')}${vk(x) && h` <i class="team">Verkauf</i>`}${(x.discount > 0 || x.rab_dias > 0) && h` <i class="team rab">Rabatt</i>`}${x.unread && h`<span class="neu-pkt" title="Neue Nachricht"></span>`}</span>${diaS(x.price + (x.tip || 0))}
      <span class="bilder">${x.lines.slice(0, 5).map(l => h`<span class="slot" title="${l.name}">${pic(S.items.get(l.item_id))}<em>${num(l.qty * l.amount)}</em></span>`)}${x.lines.length > 5 && h`<span class="soft">+${x.lines.length - 5}</span>`}</span>
      <span class="unten"><b>${label(x)}${x.status === 'unterwegs' && x.locker ? `, Fach ${x.locker}` : ''}${x.offer != null ? `, Vorschlag ${num(x.offer)}${x.offer_items?.length ? ' + Items' : ''}` : ''}</b><span>${x.eta || x.wish_time || nr(x)}</span></span></button>`;
  return h`<div class="orders ${o ? 'mit' : ''}"><section class="board"><div class="top"><h2>${team() ? 'Bestellungen' : 'Deine Bestellungen'}</h2></div>
    ${st && h`<button class="wochengeld" data-act="order" data-id="" ${o ? '' : new Raw('aria-current="true"')}><span>${ZEIT[zeit()][1]}<small>Statistik ansehen</small></span>${diaS(summe(st, zeit()).d)}</button>`}
    ${codesHtml()}
    ${all.length > 1 && h`<div class="wahl">${wahl('bs', S.boardSort, [['', 'Nach Reihenfolge'], ['teuer', 'Teuerste zuerst'], ['billig', 'Günstigste zuerst']], 'Reihenfolge')}</div>`}
    ${neu.length > 0 && h`<h3 class="teil">Neu <span>${neu.length}</span></h3>${neu.map(zug)}`}
    ${offen.length > neu.length && h`<h3 class="teil">In Arbeit <span>${offen.length - neu.length}</span></h3>${offen.filter(x => x.status !== 'neu').map(zug)}`}
    ${!offen.length && h`<p class="nix" style="color:#c9d4d0">${all.length ? 'Gerade ist nichts offen.' : team() ? 'Gerade ist nichts offen.' : 'Gerade hast du keine Bestellung. Leg im Shop was in den Warenkorb.'}</p>`}
    ${fertig.length > 0 && h`<h3 class="teil">Fertig <span>${fertig.length}</span></h3>${fertig.slice(0, viel).map(zug)}${fertig.length > viel && h`<button class="btn leer mehr-fertig" data-act="fertigalle">Alle fertigen zeigen</button>`}`}</section>
    ${o ? detail(o) : st ? statistik(st) : h`<p class="nix">Such dir links eine Bestellung aus.</p>`}</div>`;
}
// Verdienst für Tag, Woche oder Monat. Was man anklickt, merkt sich der Browser
const ZEIT = { tag: ['Heute', 'Heute verdient'], woche: ['Diese Woche', 'Diese Woche verdient'], monat: ['Dieser Monat', 'Diesen Monat verdient'] };
const zeit = () => ZEIT[ls.get('zeit')] ? ls.get('zeit') : 'woche', summe = (st, z) => (st[z] || st).wochen.at(-1);
function statistik(alle) {
  const z = zeit(), st = alle[z] || alle, w = summe(alle, z), offen = S.st.orders.filter(o => !done(o));
  return h`<section class="detail statistik"><div class="row"><h2>${ZEIT[z][1]}</h2><button class="btn leer push" data-act="reset">Zurücksetzen</button></div>
    <div class="zeiten">${Object.keys(ZEIT).map(k => h`<button data-act="zeit" data-z="${k}" aria-pressed="${String(k === z)}"><span>${ZEIT[k][0]}</span>${diaS(summe(alle, k).d)}</button>`)}</div>
    <dl class="info"><dt>Fertige Bestellungen</dt><dd>${num(w.n)}</dd><dt>Davon Trinkgeld</dt><dd>${dia(st.tip)}</dd>${st.ankauf > 0 && h`<dt>Für Ankauf bezahlt</dt><dd>${dia(st.ankauf)}</dd>`}<dt>Noch offen</dt><dd>${offen.length}</dd></dl>
    <div class="two"><div><h3>Meistverkauft</h3>${st.items.length ? h`<table class="lines">${st.items.map(x => h`<tr><td><div class="slot">${pic(S.items.get(x.id))}</div></td><td>${x.name}</td><td><b>${num(x.qty)}×</b></td></tr>`)}</table>` : h`<p class="soft">Noch nichts verkauft.</p>`}</div>
      <div><h3>Beste Kunden</h3>${st.kunden.length ? st.kunden.map(k => h`<div class="row bester">${kopf(k.name)}<b>${k.name}</b><span class="push">${dia(k.d)}</span></div>`) : h`<p class="soft">Noch keine Kunden.</p>`}</div></div>
    <div><h3>Rabatte</h3>${S.st.rabatte.length ? h`<div class="rabatte">${S.st.rabatte.map(c => h`<div class="row">${kopf(c.name)}<div><b>${c.name}</b>, ${c.pct} %<div class="soft sm"><span class="code">${c.code}</span>, ${c.used ? 'eingelöst' : 'noch nicht eingelöst'}</div></div>${!c.used && h`<button class="btn leer push" data-act="del-code" data-code="${c.code}">Löschen</button>`}</div>`)}</div>` : h`<p class="soft">Noch keine. Öffne eine fertige Bestellung, dort kannst du einen Rabatt geben.</p>`}</div></section>`;
}
const STEP = { abholung: ['writable_book', 'emerald', 'diamond_axe', 'chest', 'firework_rocket'], koordinaten: ['writable_book', 'emerald', 'diamond_axe', 'elytra', 'chest'], verkauf: ['writable_book', 'emerald', 'diamond'] };
for (const k in STEP) STEP[k] = STEP[k].map(x => 'minecraft:' + x);
function danke(o) {
  const g = S.st.gutscheine.find(g => g.order === o.id);
  return h`<div class="danke"><span class="slot">${pic({ icon: 'minecraft:firework_rocket' })}</span><div><h3>Vielen Dank für deinen Einkauf!</h3>${g ? h`<p>Als Dankeschön bekommst du <b>${g.pct} % Rabatt</b> auf deinen nächsten Einkauf. Dein Code <span class="code">${g.code}</span> wartet an der Kasse auf dich.</p>` : h`<p>Viel Spaß damit und bis zum nächsten Mal.</p>`}</div></div>`;
}
// Was die Bestellung ohne den direkten Rabatt kostet, und ob das verhandelt ist
const vorRab = o => o.price + (o.rab_dias || 0), verhandelt = o => vorRab(o) !== o.list_price - o.discount + o.fee;
// Direkt in der offenen Bestellung, ohne Code. Nur solange ein Vorschlag offen ist, muss der zuerst weg.
const direktRabatt = o => o.offer == null && vorRab(o) - o.fee >= 2 && h`<button type="button" class="btn alt rab-knopf" data-act="rabfenster" data-id="${o.id}">${o.rab_pct ? 'Rabatt ändern' : 'Rabatt geben'}</button>`;
function rabFenster(o) {
  openDlg(h`<form autocomplete="off" class="dlg" data-form="direkt" data-id="${o.id}">${top(`Rabatt für ${o.customer}`)}
    <fieldset class="wieviel"><legend>Wie viel Prozent?</legend><div class="fest">${[5, 10, 15, 20, 25, 30, 40, 50].map(n => h`<button type="button" data-act="rabpct" data-n="${n}" aria-pressed="false">${n} %</button>`)}</div>
      <input autocomplete="off" name="pct" type="number" min="1" max="90" value="${o.rab_pct || ''}" required inputmode="numeric" class="gross" placeholder="Andere Zahl" aria-label="Rabatt in Prozent" data-ch="rab"></fieldset>
    <dl class="rechnung" id="rab-sum"></dl><p class="err" role="alert"></p>
    <div class="row"><button class="btn bestell">Rabatt geben</button>${o.rab_pct > 0 && h`<button type="button" class="btn leer" data-act="rabweg" data-id="${o.id}">Rabatt weg</button>`}</div></form>`);
  rabSum();
}
// Rechnet vor, was der Kunde dann zahlt. Die Datenbank rechnet genauso.
function rabSum() {
  const f = dlg.querySelector('[data-form=direkt]'), o = f && S.st.orders.find(o => o.id === +f.dataset.id); if (!o) return;
  const p = Math.min(90, Math.max(0, Math.floor(+f.pct.value || 0))), t = o.tip || 0;
  dlg.querySelectorAll('[data-act=rabpct]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.n === p)));
  $('#rab-sum').innerHTML = h`<dt>Jetzt</dt><dd>${dia(vorRab(o) + t)}</dd><dt class="ges">Mit Rabatt</dt><dd class="ges">${diaS(vorRab(o) - rabatt(vorRab(o) - o.fee, p) + t)}</dd>`.s;
}
function rabattHtml(o) {
  const c = S.st.rabatte.find(c => c.order === o.id);
  return c ? h`<p>${o.customer} hat für diese Bestellung ${c.pct} % Rabatt bekommen: <span class="code">${c.code}</span> (${c.used ? 'eingelöst' : 'noch nicht eingelöst'})</p>` : h`<form autocomplete="off" class="deal" data-form="rabatt" data-id="${o.id}"><p><b>Rabatt für den nächsten Einkauf?</b> ${o.customer} bekommt automatisch einen Code.</p><div class="schreib"><input autocomplete="off" type="number" name="pct" id="rab-${o.id}" data-keep min="1" max="90" required inputmode="numeric" placeholder="Prozent, z. B. 5" aria-label="Rabatt in Prozent"><button class="btn alt">Rabatt geben</button></div><p class="err" role="alert"></p></form>`;
}
// Hat sich der Preis seit der Bestellung geändert? Bei Verzaubertem steckt mehr im Preis, da passt der Vergleich nicht.
const neuPreis = (o, l) => { const i = S.items.get(l.item_id); return team() && !vk(o) && !done(o) && i && !l.ench && i.amount === l.amount && i.price !== l.price && h`<div class="sm preis-neu">Preis geändert: jetzt ${dia(i.price)} im Shop. Für diese Bestellung gilt der alte Preis.</div>`; };
// Beim Abholen wählt das Team aus, in welchem Schließfach die Sachen liegen
const faecher = o => h`<div class="faecher"><b>${o.status === 'vorbereitung' ? 'Alles fertig? In welches Schließfach kommt es?' : o.locker ? 'Schließfach ändern' : 'In welchem Schließfach liegt es?'}</b><div>${[1, 2, 3].map(n => { const wer = S.st.orders.find(x => x.id !== o.id && x.status === 'unterwegs' && x.locker === n); return h`<button type="button" data-act="fach" data-id="${o.id}" data-n="${n}" aria-pressed="${String(o.locker === n)}"><b>${n}</b><span>${o.locker === n ? 'Hier drin' : wer ? `Belegt: ${wer.customer}` : 'Frei'}</span></button>`; })}</div></div>`;
const itemsHtml = l => l?.length > 0 && h`<span class="gibt">${l.map(t => h`<span><span class="slot">${pic(S.items.get(t.item_id))}</span>${num(t.qty)}× ${t.name}</span>`)}</span>`;
// Hat der Shop Nein gesagt, steht das groß da und es gilt der Preis in Dias
const neinHtml = o => o.status === 'neu' && o.offer == null && o.messages.findLast(m => m.event && !m.body.startsWith('Der Preis ist '))?.body.startsWith('Nein,') && h`<div class="nein"><b>Nein</b><p>${team() ? 'Der Vorschlag ist abgelehnt. Bezahlt wird' : 'Der Shop nimmt deinen Vorschlag nicht an. Du zahlst'} ${diaS(o.price + (o.tip || 0))}</p></div>`;
function detail(o) {
  const me = team() ? 'shop' : 'kunde', mein = !team() || o.customer === S.st.me.name, hol = o.delivery === 'abholung', v = vk(o), steps = v ? ['neu', 'angenommen', 'geliefert'] : ['neu', 'angenommen', 'vorbereitung', 'unterwegs', 'geliefert'], at = steps.indexOf(o.status), c = o.coords;
  const next = v ? { angenommen: ['geliefert', 'Items bekommen und bezahlt'] }[o.status] : { neu: ['angenommen', 'Annehmen'], angenommen: ['vorbereitung', 'Wird vorbereitet'], vorbereitung: !hol && ['unterwegs', 'Jetzt versenden'], unterwegs: !mein && ['geliefert', hol ? 'Wurde abgeholt' : 'Ist angekommen'] }[o.status];
  return h`<section class="detail"><button class="link zurueck" data-act="order" data-id="">Zurück zur Liste</button>
    <div class="row">${team() && kopf(o.customer)}<h2>${v ? team() ? `${o.customer} will verkaufen` : 'Dein Verkauf' : team() ? `Bestellung von ${o.customer}` : 'Deine Bestellung'}</h2><span class="soft">${nr(o)}${o.day_no && tagVon(o.created_at) !== 'heute' ? `, ${Tag(o)}` : ''}, ${new Date(o.created_at).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' })} Uhr</span></div>
    ${o.status === 'storniert' ? h`<div class="stand"><b>Storniert</b></div>` : h`<div class="status s${at} ${v ? 'drei' : ''}"><ol>${steps.map((s, i) => h`<li class="${i < at || o.status === 'geliefert' ? 'fertig' : i === at ? 'jetzt' : ''}" ${i === at ? new Raw('aria-current="step"') : ''}><span class="slot">${pic({ icon: STEP[v ? 'verkauf' : hol ? 'abholung' : 'koordinaten'][i] })}</span><b>${label({ ...o, status: s })}</b></li>`)}</ol>
      ${!v && !done(o) && h`<p>Aktuelle Lieferzeit: <b>${o.eta || 'noch offen'}</b></p>`}</div>`}
    ${neinHtml(o)}
    ${mein && !v && o.status === 'geliefert' && danke(o)}
    ${hol && !v && o.status === 'unterwegs' && o.locker && h`<div class="fach"><b>Schließfach ${o.locker}</b><span>${S.st.settings.pickup_place}</span><p>${mein ? 'Dein Paket liegt hier. Leg deine Bezahlung einfach da rein:' : `${o.customer} legt die Bezahlung hier rein:`} ${dia(o.price + (o.tip || 0))}</p>${itemsHtml(o.pay_items)}</div>`}
    ${team() && hol && !v && ['vorbereitung', 'unterwegs'].includes(o.status) && faecher(o)}
    ${team() && next && o.status !== 'neu' && h`<button class="btn annehmen" data-act="status" data-id="${o.id}" data-s="${next[0]}">${next[1]}</button>`}
    ${team() && o.status === 'neu' && o.offer == null && h`<button class="btn annehmen" data-act="status" data-id="${o.id}" data-s="angenommen">${v ? 'Verkauf annehmen' : 'Bestellung annehmen'}</button>`}
    ${chef() && !v && !done(o) && direktRabatt(o)}
    ${o.discount > 0 && h`<p class="mit-rabatt"><b>Rabattcode eingelöst</b><span class="code">${o.coupon}</span><span>${num(o.discount)} ${o.discount === 1 ? 'Dia' : 'Dias'} gespart</span></p>`}
    ${o.rab_dias > 0 && h`<p class="mit-rabatt"><b>${o.rab_pct} % Rabatt vom Shop</b><span>${num(o.rab_dias)} ${o.rab_dias === 1 ? 'Dia' : 'Dias'} gespart</span></p>`}
    ${o.rab_dias > 0 && mein && o.offer == null && ['neu', 'angenommen', 'vorbereitung'].includes(o.status) && h`<div class="jetzt-spaeter"><span><b>Jetzt nutzen</b><small>Gilt für diese Bestellung</small></span><button type="button" data-act="spaeter" data-id="${o.id}"><b>Für später aufheben</b><small>Du bekommst einen Code</small></button></div>`}
    <table class="lines">${o.lines.map(l => h`<tr><td><div class="slot">${pic(S.items.get(l.item_id))}</div></td><td><b>${num(l.qty * l.amount)}×</b> ${l.name}${l.ench && h`<div class="sm vz-text">${l.ench}</div>`}<div class="soft sm">${dia(l.price)} ${l.amount > 1 ? `pro ${l.amount} Stück` : 'pro Stück'}</div>${neuPreis(o, l)}</td><td>${dia(l.sum)}</td></tr>`)}
      ${o.discount > 0 && h`<tr><td></td><td>Rabatt (${o.coupon})</td><td>−${dia(o.discount)}</td></tr>`}${o.fee > 0 && h`<tr><td></td><td>Lieferung zu Koordinaten</td><td>${dia(o.fee)}</td></tr>`}${o.tip > 0 && h`<tr><td></td><td>Trinkgeld</td><td>${dia(o.tip)}</td></tr>`}${o.rab_dias > 0 && verhandelt(o) && h`<tr><td></td><td>Verhandelter Preis <span class="alt-preis">${num(o.list_price - o.discount + o.fee)}</span></td><td>${dia(vorRab(o))}</td></tr>`}${o.rab_dias > 0 && h`<tr><td></td><td>Rabatt (${o.rab_pct} %)</td><td>−${dia(o.rab_dias)}</td></tr>`}<tr class="sum"><td></td><td>${verhandelt(o) && !o.rab_dias ? h`Verhandelter Preis <span class="alt-preis">${num(o.list_price - o.discount + o.fee)}</span>` : v ? team() ? 'Du zahlst' : 'Du bekommst' : 'Zu zahlen'}</td><td>${diaS(o.price + (o.tip || 0))}</td></tr>${(o.pay_items || []).map(t => h`<tr><td><div class="slot">${pic(S.items.get(t.item_id))}</div></td><td>${num(t.qty)}× ${t.name}<br><span class="soft">Bezahlung</span></td><td></td></tr>`)}${(o.tip_items || []).map(t => h`<tr><td><div class="slot">${pic(S.items.get(t.item_id))}</div></td><td>${num(t.qty)}× ${t.name}<br><span class="soft">Trinkgeld</span></td><td></td></tr>`)}</table>
    <dl class="info"><dt>Übergabe</dt><dd>${v ? 'Items hinbringen' + (S.st.settings.pickup_place ? ` (${S.st.settings.pickup_place})` : ', den Ort sagt der Shop im Chat') : c ? `${c.dim}: X ${c.x}${c.y !== '' ? `, Y ${c.y}` : ''}, Z ${c.z}` : 'Abholen' + (S.st.settings.pickup_place ? ` (${S.st.settings.pickup_place})` : '')}</dd>${o.wish_time && h`<dt>Wunschzeit</dt><dd>${o.wish_time}</dd>`}</dl>
    ${o.status === 'neu' && (team() || !neinHtml(o)) && h`<div class="deal">${o.offer != null ? o.offer_by === me ? h`<p>Dein Vorschlag: ${diaS(o.offer)}</p>${itemsHtml(o.offer_items)}<p>Jetzt ist ${me === 'shop' ? o.customer : 'der Shop'} dran.</p>` : h`<div class="row"><div><p>${o.offer_by === 'shop' ? 'Der Shop' : o.customer} schlägt vor: ${diaS(o.offer)}</p>${itemsHtml(o.offer_items)}</div><span class="row push"><button class="btn" data-act="deal" data-y="1" data-id="${o.id}" data-n="${o.offer}">Annehmen</button><button class="btn rot" data-act="deal" data-id="${o.id}" data-n="${o.offer}">Nein</button></span></div>` : h`<p><b>Verhandeln:</b> Schlag einen anderen Gesamtpreis vor.</p>`}
      <form autocomplete="off" class="schreib" data-form="offer" data-id="${o.id}"><input autocomplete="off" type="number" min="0" name="n" id="offer-${o.id}" data-keep required placeholder="Dias" aria-label="Dein Vorschlag in Dias"><button class="btn alt">Vorschlagen</button></form></div>`}
    ${team() && !v && !done(o) && h`<form autocomplete="off" class="schreib" data-form="eta" data-id="${o.id}"><input autocomplete="off" name="eta" id="eta-${o.id}" data-keep maxlength="60" placeholder="Lieferzeit, z. B. heute 19 Uhr" aria-label="Lieferzeit"><button class="btn alt">Zeit setzen</button></form>`}
    ${o.status === 'unterwegs' && mein && h`<button class="btn annehmen" data-act="status" data-id="${o.id}" data-s="geliefert">${hol ? 'Ich habe es abgeholt' : 'Ist bei mir angekommen'}</button>`}
    ${!done(o) && (team() || o.status === 'neu' || !vk(o) && o.status === 'angenommen') ? h`<div class="row"><button class="btn leer push" data-act="status" data-id="${o.id}" data-s="storniert">Stornieren</button></div>` : ''}
    ${chef() && !v && o.status === 'geliefert' && rabattHtml(o)}
    <h3>Chat mit ${team() ? o.customer : 'dem Shop'}</h3><div class="chat">${o.messages.map((m, i) => { const a = o.messages[i - 1], same = a && !a.event && a.author === m.author; return m.event ? h`<p class="msg ev">${m.body}<small>${m.author}, ${when(m.at)}</small></p>` : h`<div class="msg ${m.side === me ? 'mein' : ''}">${!same && h`${kopf(m.author)}<b class="von">${m.author}${m.side === 'shop' && h` <i class="team">${m.author === 'Duso_gamer' ? 'Owner' : 'Team'}</i>`}</b>`}<span class="blase">${m.body}<small>${when(m.at).split(', ').pop()}</small></span></div>`; })}${!o.messages.length && h`<p class="soft">Der Chat wurde 3 Tage nach dem Abschluss gelöscht.</p>`}</div>
    ${done(o) && o.messages.length > 0 && h`<p class="sm soft">Diese Bestellung verschwindet nach einem Tag.</p>`}
    <form autocomplete="off" class="schreib" data-form="msg" data-id="${o.id}"><input name="t" id="msg-${o.id}" data-keep maxlength="500" required placeholder="Nachricht schreiben" aria-label="Nachricht" autocomplete="off"><button class="btn">Senden</button></form></section>`;
}
async function openOrder(id) {
  if (S.view !== 'orders') { S.view = 'orders'; S.boardFilter = 'offen'; scrollTo(0, 0); }
  S.order = id; paint(); const o = S.st.orders.find(x => x.id === id);
  if (o?.unread) { await call('seen', { p_order: id }); await sync(); }
}

/* ---------- Leute ---------- */
function peopleView() {
  const s = S.st, e = s.settings;
  return h`<section class="panel offenzu ${e.is_open ? '' : 'zu'}"><div><h2>Der Shop ist ${e.is_open ? 'offen' : 'geschlossen'}</h2><p class="soft">${e.is_open ? 'Alle auf der Liste können bestellen.' : 'Gerade kann niemand bestellen.'}</p></div><button class="btn ${e.is_open ? 'rot' : ''}" data-act="offen">${e.is_open ? 'Shop schließen' : 'Shop öffnen'}</button></section>
  <div class="cols"><div class="stack">${s.requests.length > 0 && h`<section class="panel"><h2>Wollen rein</h2>${s.requests.map(r => h`<div class="anfrage"><div class="row">${kopf(r.name)}<div><b>${r.name}</b><div class="soft sm">${r.spielt ? 'Spielt schon auf dem Server mit' : 'Spielt noch nicht auf dem Server mit'}</div></div><span class="row push"><button class="btn" data-act="req" data-y="1" data-id="${r.id}">Reinlassen</button><button class="btn leer" data-act="req" data-id="${r.id}">Nein</button></span></div>
      <div class="chat klein">${reqChat(r, 'chef')}</div><form autocomplete="off" class="schreib" data-form="reqreply" data-id="${r.id}"><input name="t" id="rq-${r.id}" data-keep maxlength="500" required placeholder="Nachricht schreiben" aria-label="Nachricht" autocomplete="off"><button class="btn alt">Senden</button></form></div>`)}</section>`}
    <section class="panel"><div class="row"><h2>Wer reindarf</h2><button class="btn leer push" data-act="pwzeigen">${S.pw ? 'Passwörter verstecken' : 'Passwörter zeigen'}</button></div>${s.members.map(m => h`<div class="person ${m.active ? '' : 'aus'}">${kopf(m.name)}<div><b>${m.name}</b> ${m.owner ? h`<span class="owner">Owner</span>` : m.role === 'team' ? h`<span class="owner team">Team</span>` : ''}${!m.active && h` <span class="pct">Gesperrt</span>`}
      <div class="soft sm">${m.owner ? 'Darf alles' : m.role === 'team' ? 'Bestellungen und Chat' + (m.can_price ? ', Preise und Items' : '') : 'Shop und eigene Bestellungen'}, ${m.last_seen ? 'zuletzt da am ' + new Date(m.last_seen).toLocaleDateString(LOC) : 'war noch nie da'}</div>${!m.owner && (m.has_pass ? S.pw && h`<div class="pw">Passwort: <b>${m.pass || 'neu vergeben unter Ändern'}</b></div>` : h`<div class="err sm">Braucht noch ein Passwort. Klick auf Ändern.</div>`)}</div>
      <span class="row push"><button class="btn leer" data-act="member" data-id="${m.id}">Ändern</button>${!m.owner && h`<button class="btn leer" data-act="sperr" data-id="${m.id}">${m.active ? 'Sperren' : 'Entsperren'}</button><button class="btn rot" data-act="del-member" data-id="${m.id}">Kicken</button>`}</span></div>`)}</section></div>
    <div class="stack"><form autocomplete="off" class="panel" data-form="new-member"><h2>Jemanden hinzufügen</h2><label class="f">Minecraft-Username<input name="name" id="nm-name" data-keep required maxlength="20" autocomplete="off"></label>${roleSel('kunde', false)}<label class="f">Eigenes Passwort<input name="pass" id="nm-pass" data-keep required minlength="4" maxlength="60" autocomplete="off"><small>Mindestens 4 Zeichen, im Team 8. Damit loggt sich nur diese Person ein.</small></label><p class="err" role="alert"></p><button class="btn">Hinzufügen</button></form>
    <form autocomplete="off" class="panel" data-form="settings"><h2>Abholen und Liefern</h2><div class="row"><div><b>Abholen ist ${e.pickup_on ? 'an' : 'aus'}</b><div class="soft sm">${e.pickup_on ? 'Man kann abholen oder liefern lassen.' : 'Gerade wird nur geliefert.'}</div></div><button type="button" class="btn push ${e.pickup_on ? 'rot' : ''}" data-act="abhol">${e.pickup_on ? 'Ausschalten' : 'Einschalten'}</button></div><label class="f">Abholort<input autocomplete="off" name="pickup_place" id="e-ort" data-keep maxlength="120" value="${e.pickup_place}" placeholder="z. B. am Spawn"></label><p class="soft">Lieferung zu Koordinaten kostet immer ${dia(e.delivery_fee)} extra.</p><p class="err" role="alert"></p><button class="btn">Speichern</button></form></div></div>`;
}
const roleSel = (r, p) => h`<label class="f">Rolle<select name="role" data-ch="rolle">${Object.entries({ kunde: 'Kunde: Shop und eigene Bestellungen', team: 'Team: kümmert sich um Bestellungen' }).map(([v, t]) => h`<option value="${v}" ${v === r ? new Raw('selected') : ''}>${t}</option>`)}</select></label><label class="c" data-nur-team ${r === 'team' ? '' : new Raw('hidden')}><input type="checkbox" name="can_price" ${p ? new Raw('checked') : ''}> Darf auch Preise und Items ändern</label>`;
function editMember(m) {
  openDlg(h`<form autocomplete="off" class="dlg" data-form="member" data-id="${m.id}">${top(m.name)}${m.owner ? h`<input type="hidden" name="name" value="${m.name}"><input type="hidden" name="role" value="chef">` : h`<label class="f">Username<input name="name" required maxlength="20" value="${m.name}" autocomplete="off"></label>${roleSel(m.role, m.can_price)}`}
    <label class="f">${m.owner ? 'Neues Passwort' : 'Passwort'}<input name="pass" autocomplete="off" maxlength="60" value="${m.pass || ''}" placeholder="${m.owner ? 'leer lassen: bleibt wie es ist' : 'Passwort vergeben'}">${!m.owner && h`<small>Das ist das aktuelle Passwort. Groß und klein ist beim Einloggen egal.</small>`}</label><p class="err" role="alert"></p><div class="row"><button class="btn">Speichern</button></div></form>`);
}

/* ---------- Klicks ---------- */
const patch = async (ids, p) => { await call('items_patch', { p_ids: ids, p_patch: p }); await sync(); };
const sure = (t, yes, act) => { openDlg(h`<div class="dlg">${top(t)}<p class="err" role="alert"></p><div class="row"><button class="btn rot" id="yes">${yes}</button><button class="btn leer" data-act="close">Abbrechen</button></div></div>`); $('#yes').onclick = e => run(e.target, async () => { await act(); dlg.close(); }); };
const A = {
  sprache: d => setzeSprache(d.l),
  menu: () => menu(),
  regeln: () => openDlg(h`<div class="dlg">${top('Regeln')}${regeln()}</div>`),
  offen: async () => { const e = S.st.settings; ton.offen(!e.is_open); try { await call('settings', { p_set: { ...e, is_open: !e.is_open } }); } catch (x) { ton.offen(e.is_open); throw x; } await sync(); toast(S.st.settings.is_open ? 'Der Shop ist offen.' : 'Der Shop ist geschlossen.'); },
  abhol: async () => { const e = S.st.settings; await call('settings', { p_set: { ...e, pickup_on: !e.pickup_on } }); await sync(); toast(S.st.settings.pickup_on ? 'Abholen ist an.' : 'Abholen ist aus, es wird nur geliefert.'); },
  sperr: async d => { const m = S.st.members.find(x => x.id === +d.id); await call('member_save', { p_id: m.id, p_name: m.name, p_role: m.role, p_active: !m.active, p_pass: null, p_can_price: m.can_price }); await sync(); },
  gate: d => { clearTimeout(reqT); reqN++; if (d.m === 'warten') return warten(); const n = app.querySelector('.ticket [name=name]')?.value.trim(); if (n) S.gate = { name: n }; gate(d.m); },
  go: d => { S.da = d.v === 'da'; S.view = S.da ? 'shop' : d.v; S.q = ''; S.cat = ''; S.wegL = ''; order = null; S.only = ''; S.nach = ''; if (d.v !== 'orders') S.order = null; paint(); scrollTo(0, 0); },
  logout: async () => { await rpc('duso_logout', { p_token: S.token }).catch(() => {}); leave(); },
  lweg: d => { const alt = S.wegL; S.wegL = d.k; for (const k of [alt, d.k]) if (k && k !== '*') tile(+k); allesWeg(); },
  // Löschen heißt nur: nicht mehr im Lager gezählt. Im Shop bleibt es und ist wieder bestellbar
  lraus: async d => { const ids = d.k === '*' ? filtered().map(i => i.id) : [+d.k]; S.wegL = ''; if (!ids.length) return; const an = lagerAn() && S.lager === 3; await patch(ids, an ? { buy: null } : { stock: null }); order = null; fillGrid(true); toast(an ? 'Wird nicht mehr angekauft.' : ids.length === 1 ? 'Aus dem Lager gelöscht.' : `${num(ids.length)} Items aus dem Lager gelöscht.`); },
  lager: d => { S.wegL = ''; S.lager = +d.n; S.q = ''; S.cat = ''; S.only = ''; order = null; paint(); scrollTo(0, 0); if (S.lager === 1 || S.lager === 3) $('#q')?.focus(); },
  ankauf: () => { A.go({ v: 'manage' }); A.lager({ n: 3 }); },
  sell: d => sellItem(S.items.get(+d.id)),
  cat: d => { S.cat = d.c; order = null; counts(); const s = $('.cats-m'); if (s) s.value = S.cat; fillGrid(true); scrollTo(0, 0); },
  show: d => showItem(S.items.get(+d.id)),
  setz: d => setQty(+d.n),
  weg: d => { S.weg = d.k; coNeu(); dlg.querySelector('.frage .rot')?.focus(); },
  raus: d => { const ks = d.k === '*' ? [...S.cart.keys()] : [d.k]; S.weg = ''; for (const k of ks) S.cart.delete(k); cart(); for (const k of ks) tile(teile(k).id); if (S.cart.size) coNeu(); else { dlg.close(); toast('Dein Warenkorb ist leer.'); } },
  fertigalle: () => { S.fertigAlle = true; paint(); },
  einloesen: d => { if (!S.cart.size) return toast('Leg erst etwas in den Warenkorb.'); checkout(); A.code(d); $('#co-codes').scrollIntoView({ block: 'center' }); },
  code: d => { const c = dlg.querySelector('[name=code]'); c.value = codeAus(c.value) === d.code ? '' : d.code; coSum(); },
  rabfenster: d => rabFenster(S.st.orders.find(o => o.id === +d.id)),
  rabpct: d => { dlg.querySelector('[name=pct]').value = d.n; rabSum(); },
  spaeter: d => { const o = S.st.orders.find(o => o.id === +d.id); sure(`Rabatt aufheben? Du zahlst jetzt ${num(vorRab(o) + (o.tip || 0))} Dias.`, 'Aufheben', async () => { const c = await call('rabatt_spaeter', { p_order: +d.id }); await sync(); toast(`Dein Code ${c} wartet an der Kasse.`); }); },
  rabweg: async d => { await call('rabatt', { p_order: +d.id, p_pct: 0 }); dlg.close(); await sync(); toast('Rabatt ist weg.'); },
  'del-code': d => sure(`Rabattcode ${d.code} löschen?`, 'Löschen', async () => { await call('coupon_delete', { p_code: d.code }); await sync(); }),
  miadd: d => { const w = d.w, m = S.mit[w]; if (m.size >= 5) return toast('Höchstens 5 verschiedene Items.'); m.set(+d.id, 1); $(`#${w}-q`).value = ''; mitSuche(w); mitItems(w); const e = $(`#${w}-items [data-id="${+d.id}"]`); e?.focus(); e?.select?.(); },
  miweg: d => { S.mit[d.w].delete(+d.id); mitItems(d.w); },
  tip: d => { dlg.querySelector('[name=tip]').value = +d.n || ''; coSum(); },
  mehr: d => { const v = Math.floor(+dlg.querySelector('[name=qty]').value || 0); setQty(+d.n === 64 && v === 1 ? 64 : v + +d.n); },
  ench: d => {
    const x = ench().find(e => e.k === d.k), l = +d.l;
    if (wahl[x.k] === l && !x.ps) delete wahl[x.k]; else wahl[x.k] = l;
    vzNeu();
    sumUp(dlg.querySelector('[name=qty]'));
  },
  buchzurueck: () => { wahl = buecher.pop(); vzNeu(); buchNeu(); },
  buchrest: () => buchDazu(true),
  plus: d => { const k = ckey(+d.id, start(S.items.get(+d.id))); menge(k, (S.cart.get(k) || 0) + 1); coNeu(); tile(+d.id); },
  close: () => dlg.close(), checkout: () => checkout(), edit: d => editItem(d.id && S.items.get(+d.id)),
  'del-item': d => sure(`"${S.items.get(+d.id).name}" wirklich löschen?`, 'Löschen', async () => { await call('item_delete', { p_id: +d.id }); await sync(); }),
  order: d => openOrder(d.id ? +d.id : null),
  fach: async d => { await call('locker', { p_order: +d.id, p_n: +d.n }); await sync(); toast(`Liegt in Schließfach ${d.n}.`); },
  deal: async d => { await call('answer', { p_order: +d.id, p_amount: +d.n, p_yes: !!d.y }); await sync(); },
  status: async d => { const go = async () => { await call('status', { p_order: +d.id, p_status: d.s }); await sync(); const o = S.st.orders.find(o => o.id === +d.id); if (d.s === 'geliefert' && o && !vk(o) && o.customer === S.st.me.name) { ton.play('bestellt'); regen(); $('.danke')?.scrollIntoView({ block: 'center' }); } }; if (d.s === 'storniert') sure(vk(S.st.orders.find(o => o.id === +d.id)) ? 'Verkauf wirklich stornieren?' : 'Bestellung wirklich stornieren?', 'Stornieren', go); else await go(); },
  member: d => editMember(S.st.members.find(m => m.id === +d.id)), 'del-member': d => sure(`${S.st.members.find(m => m.id === +d.id).name} wirklich kicken?`, 'Kicken', async () => { await call('member_delete', { p_id: +d.id }); await sync(); }),
  req: async d => { const q = S.st.requests.find(x => x.id === +d.id); if (d.y) { await call('request_accept', { p_id: q.id }); await sync(); return toast(`${q.name} ist jetzt drin.`); } sure(`${q.name} wirklich ablehnen?`, 'Ablehnen', async () => { await call('request_delete', { p_id: q.id }); await sync(); }); },
  zeit: d => { ls.set('zeit', d.z); paint(); },
  reset: () => { const z = zeit(); sure({ tag: 'Verdienst von heute auf 0 setzen?', woche: 'Verdienst dieser Woche auf 0 setzen?', monat: 'Verdienst dieses Monats auf 0 setzen?' }[z], 'Auf 0 setzen', async () => { await call('stats_reset', { p_was: z }); await sync(); toast('Steht wieder auf 0.'); }); },
  pwzeigen: () => { S.pw = !S.pw; paint(); },
};
const F = {
  setup: async f => { if (f.pass.trim().toLowerCase() === 'duso express') throw new Error('Nimm ein anderes Passwort. Das errät jeder.'); const r = await rpc('duso_setup', { p_pass: f.pass }); S.info = await rpc('duso_info'); await login(r.token, f.name); },
  login: async f => { const n = f.name.trim(), r = await rpc('duso_login', { p_name: n, p_pass: f.pass.trim() }); if (r.error) throw new Error(r.error); ls.set('name', n); if (r.anfrage) { ls.set('anfrage', r.anfrage); return warten(); } if (r.step === 'anfrage') { S.gate = { name: n }; return gate('request', 'Diesen Namen gibt es hier noch nicht. Erstell dir ein Konto.'); } await login(r.token, n); },
  request: async f => { const n = f.name.trim(); ls.set('anfrage', await rpc('duso_request', { p_name: n, p_pass: f.pass.trim(), p_note: f.note, p_spielt: !!f.spielt })); ls.set('name', n); S.gate = null; S.req = null; await warten(); },
  reqsay: async (f, d, el) => { await rpc('duso_request_say', { p_req: ls.get('anfrage'), p_body: f.t }); el.reset(); await warten(); },
  reqreply: async (f, d, el) => { await call('request_reply', { p_id: +d.id, p_body: f.t }); el.reset(); await sync(); },
  add: async (f, d) => { if (buecher) return buchDazu(); menge(ckey(+d.id, wahl), +f.qty); dlg.close(); tile(+d.id); },
  item: async (f, d) => { const i = S.items.get(+d.id); await call('item_save', { p_item: { id: i.id, name: i.name, category: f.category, icon: i.icon, price: +f.price, amount: +f.amount, stock: f.stock === '' ? null : +f.stock, visible: !!f.visible } }); dlg.close(); await sync(); toast('Gespeichert.'); },
  order: async f => {
    const id = await call('order', { p_cart: [...S.cart].map(([k, qty]) => { const t = teile(k); return { id: t.id, qty, ench: t.e || {} }; }), p_delivery: f.delivery, p_coords: f.delivery === 'koordinaten' ? { x: f.x.trim(), y: f.y.trim(), z: f.z.trim(), dim: f.dim } : null, p_wish: '', p_note: f.note, p_offer: f.preis === 'eigen' ? +f.offer : null, p_tip: +f.tip || 0, p_code: f.preis === 'eigen' ? '' : codeAus(f.code), p_tip_items: mitListe('tip'), p_offer_items: f.preis === 'eigen' ? mitListe('pay') : [] });
    S.cart.clear(); dlg.close(); S.view = 'orders'; await sync(); S.boardFilter = 'offen'; S.order = +id; paint(); scrollTo(0, 0); ton.play('bestellt'); regen(); toast('Bestellt! Schreib im Chat, wenn noch was ist.');
  },
  sell: async (f, d) => {
    const id = await call('sell', { p_id: +d.id, p_qty: +f.qty, p_price: +d.p, p_amount: +d.n, p_note: f.note });
    dlg.close(); await sync(); S.view = 'orders'; S.boardFilter = 'offen'; S.order = +id; paint(); scrollTo(0, 0); ton.play('bestellt'); toast('Angeboten! Schreib im Chat, wenn noch was ist.');
  },
  offer: async (f, d, el) => { await call('offer', { p_order: +d.id, p_amount: +f.n }); el.reset(); await sync(); },
  direkt: async (f, d) => { await call('rabatt', { p_order: +d.id, p_pct: +f.pct }); dlg.close(); await sync(); toast(`${+f.pct} % Rabatt gegeben.`); },
  rabatt: async (f, d) => { const c = await call('coupon', { p_order: +d.id, p_pct: +f.pct }); await sync(); toast(`Rabattcode ${c} ist gespeichert.`); },
  eta: async (f, d, el) => { await call('eta', { p_order: +d.id, p_eta: f.eta }); el.reset(); await sync(); },
  msg: async (f, d, el) => { await call('message', { p_order: +d.id, p_body: f.t }); el.reset(); await sync(); $('.chat').scrollTop = 1e9; },
  'new-member': async (f, d, el) => { await call('member_save', { p_id: null, p_name: f.name, p_role: f.role, p_active: true, p_pass: f.pass || null, p_can_price: !!f.can_price }); el.reset(); await sync(); toast(`${f.name} darf jetzt rein.`); },
  member: async (f, d, el) => { const alt = S.st.members.find(m => m.id === +d.id); if (f.pass === alt.pass) f.pass = ''; await call('member_save', { p_id: +d.id, p_name: f.name, p_role: f.role, p_active: S.st.members.find(m => m.id === +d.id).active, p_pass: f.pass || null, p_can_price: !!f.can_price }); dlg.close(); await sync(); toast('Gespeichert.'); },
  settings: async f => { await call('settings', { p_set: { pickup_place: f.pickup_place, is_open: S.st.settings.is_open } }); await sync(); toast('Gespeichert.'); },
};
async function login(token, name) { S.token = token; ls.set('token', token); ls.set('anfrage', null); clearTimeout(reqT); reqN++; S.req = null; ls.set('name', name.trim()); await enter(); }
const setQty = n => { const f = dlg.querySelector('[name=qty]'); f.value = Math.max(1, Math.min(+f.max || 1, n)); sumUp(f); };
const sumUp = f => { const i = S.items.get(+f.form.dataset.id); for (const b of dlg.querySelectorAll('[data-act=setz]')) b.setAttribute('aria-pressed', String(b.dataset.n === f.value)); if (buecher && f.form.dataset.form === 'add') return buchNeu(); const q = Math.max(1, +f.value || 1); $('#sum').innerHTML = f.form.dataset.form === 'sell' ? diaS(f.form.dataset.p * q).s : dia(cost(i, Math.max(1, +f.value || 1), wahl)).s; };
const C = {
  rab: () => rabSum(),
  rolle: e => { e.form.querySelector('[data-nur-team]').hidden = e.value !== 'team'; },
  lsort: e => { S.lsort = e.value; order = null; fillGrid(true); },
  cat: e => A.cat({ c: e.value }), only: e => { S.only = e.value; order = null; fillGrid(true); }, sort: e => { S.sort = e.value; order = null; fillGrid(true); }, bf: e => { S.boardFilter = e.value; paint(); }, bs: e => { S.boardSort = e.value; paint(); },
  nach: e => { S.nach = e.value; order = null; fillGrid(true); obenTipps(); },
  stock: async e => { if (!e.checkValidity()) throw new Error('Gib beim Lager eine Zahl ab 0 ein.'); const zurueck = lagerAn() && +e.value > 0 && !S.items.get(+e.dataset.id).visible; await patch([+e.dataset.id], { stock: e.value === '' ? null : +e.value, ...(zurueck ? { visible: true } : {}) }); mark(e); toast(e.value === '' ? 'Lager wird nicht mehr gezählt.' : `Lager gespeichert: ${num(+e.value)} Stück.${zurueck ? ' Wieder im Shop.' : ''}`); if (lagerAn()) { if (!inListe(S.items.get(+e.dataset.id))) e.closest('.item')?.remove(); lagerNeu(); } },
  // Ankauf: links Dias, rechts für wie viele Stück. Gespeichert wird, sobald Dias drinstehen
  buy: async e => {
    const [d, n] = e.closest('.bekommt').querySelectorAll('input'), id = +e.dataset.id;
    if (!d.checkValidity() || !n.checkValidity() || n.value === '') throw new Error('Gib ganze Zahlen ab 1 ein.');
    if (d.value === '' && S.items.get(id).buy == null) return;
    await patch([id], d.value === '' ? { buy: null } : { buy: +d.value, buy_n: +n.value }); mark(e);
    toast(d.value === '' ? 'Wird nicht mehr angekauft.' : `Gespeichert: ${num(+d.value)} ${+d.value === 1 ? 'Dia' : 'Dias'} ${fuer(S.items.get(id))}.`); lagerNeu();
  },
  price: async e => { if (e.value === '' || !e.checkValidity()) throw new Error('Gib einen Preis ab 0 Dias ein.'); await patch([+e.dataset.id], { price: +e.value }); mark(e); }, vis: async e => patch([+e.dataset.id], { visible: e.checked }),
  zeig: e => { for (const i of e.form.querySelectorAll('[name=pass]')) i.type = e.checked ? 'text' : 'password'; },
  miq: e => { const w = e.dataset.w; S.mit[w].set(+e.dataset.id, Math.min(9999, Math.max(1, Math.floor(+e.value || 1)))); mitItems(w); },
  sum: sumUp, dv: coSum, tip: coSum, cq: e => { const id = e.dataset.k, q = Math.min(+e.max, Math.floor(+e.value || 0)); if (q > 0) S.cart.set(id, q); else S.cart.delete(id); cart(); tile(teile(id).id); if (!S.cart.size) return dlg.close(); coNeu(); },
};
// Nach dem Preisändern: gelben Strich weg, ohne das Feld unter den Fingern auszutauschen
function mark(e) { const t = e.closest('.item'); if (t && !t.contains(document.activeElement)) tile(+e.dataset.id); }
async function run(el, f) { const b = el?.closest('button') || el?.querySelector?.('button.btn:not([type=button])'); if (b?.disabled) return; if (b) b.disabled = true; try { await f(); } catch (e) { const o = el?.querySelector?.('.err'); if (e.message !== 'SESSION' && o) o.textContent = e.message; else fail(e); } finally { if (b) b.disabled = false; } }
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) run(b, () => A[b.dataset.act](b.dataset)); else if (e.target === dlg) dlg.close(); });
document.addEventListener('submit', e => { const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault(); const o = f.querySelector('.err'); if (o) o.textContent = ''; run(f, () => F[f.dataset.form](Object.fromEntries(new FormData(f)), f.dataset, f)); });
document.addEventListener('change', e => { const k = e.target.dataset.ch; if (k) run(null, () => C[k](e.target)); });
let qT; document.addEventListener('input', e => { if (e.target.dataset.mit) mitSuche(e.target.dataset.mit); else if (e.target.id === 'q') { clearTimeout(qT); qT = setTimeout(() => { S.q = e.target.value; order = null; fillGrid(true); scrollTo(0, 0); }, 180); } else if (e.target.dataset.ch === 'sum') sumUp(e.target); else if (e.target.dataset.ch === 'tip') coSum(); else if (e.target.dataset.ch === 'rab') rabSum(); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.target.dataset?.mit || e.target.name === 'code' || e.target.dataset?.ch === 'miq')) { e.preventDefault(); e.target.dataset.mit ? $(`#${e.target.dataset.mit}-treffer button`)?.click() : e.target.blur(); } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset?.ch === 'price') e.target.blur(); });

/* ---------- Los ---------- */
(async () => {
  try {
    await ladeNamen();
    S.info = await rpc('duso_info');
    if (S.token && !S.info.setup) { try { await enter(); return; } catch (e) { if (e.message !== 'SESSION') throw e; S.token = null; S.st = null; } }
    if (ls.get('anfrage') && !S.info.setup) await warten(); else gate();
  } catch (e) { console.error(e); app.innerHTML = h`<p class="laden">${e.message || 'Der Shop lädt nicht.'}</p>`.s; }
})().finally(() => { if (nachUpdate) { nachUpdate.classList.add('fertig'); sessionStorage.setItem('duso.gezeigt', 1); setTimeout(() => nachUpdate.remove(), 700); } });
