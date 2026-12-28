// Zeichnet Item-Bilder wie im Minecraft-Inventar.
// Modelle und Texturen werden live aus den offiziellen Mod-Dateien (Modrinth) bzw. von mcasset.cloud
// gelesen, gezeichnet und nur in deinem Browser gespeichert. In diesem Repo liegen keine fremden Texturen.

const VANILLA = 'https://assets.mcasset.cloud/1.21.1/assets/minecraft/';
const VERSION = 'v2';
const SIZE = 64, SS = 2, N = SIZE * SS;

/* ---------- kleiner Speicher (IndexedDB) ---------- */
const dbp = new Promise(res => {
  try {
    const r = indexedDB.open('duso-express', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => res(null);
  } catch { res(null); }
});
export async function kvGet(k) {
  const db = await dbp; if (!db) return;
  return new Promise(res => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(); });
}
export async function kvSet(k, v) {
  const db = await dbp; if (!db) return;
  try { db.transaction('kv', 'readwrite').objectStore('kv').put(v, k); } catch { /* Speicher voll: egal */ }
}

/* ---------- Dateien lesen ---------- */
const once = new Map();
const memo = (k, f) => { if (!once.has(k)) once.set(k, f().catch(e => { once.delete(k); throw e; })); return once.get(k); };

async function load(url, opt, tries = 3) {
  for (let t = 1; ; t++) {
    let r;
    try { r = await fetch(url, opt); } catch (e) { if (t >= tries) throw e; }
    if (r?.ok) return r;
    if (r && r.status !== 429 && r.status < 500) throw new Error(r.status + ' ' + url);
    if (t >= tries) throw new Error('Laden fehlgeschlagen: ' + url);
    await new Promise(z => setTimeout(z, 600 * t));
  }
}
const inflate = b => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
const sources = () => memo('src', async () => (await load('katalog/quellen.json')).json());
// Die ersten 15 Quellen haben eine eigene Liste, die später dazugekommenen stehen zusammen in einer Datei
const neue = () => memo('ixneu', async () => (await load('katalog/bilder-neu.json')).json());
const index = i => i > 14 ? neue().then(n => n[i]) : memo('ix' + i, async () => (await load(`katalog/bilder-${i}.json`)).json());
const range = (url, off, len) => load(url, { headers: { Range: `bytes=${off}-${off + len - 1}` } }).then(r => {
  if (r.status !== 206) throw new Error('Server kann keine Teilstücke'); return r;
});

// Viele kleine Dateien liegen in der Mod-Datei nah beieinander. Was gleichzeitig gebraucht wird, kommt in einem Rutsch.
const queue = new Map();
function piece(url, off, len) {
  return new Promise((res, rej) => {
    if (!queue.has(url)) { queue.set(url, []); setTimeout(() => flush(url), 25); }
    queue.get(url).push({ off, end: off + len, res, rej });
  });
}
function flush(url) {
  const l = queue.get(url).sort((a, b) => a.off - b.off), groups = []; queue.delete(url);
  for (const p of l) {
    const g = groups[groups.length - 1];
    if (g && p.off - g.end < 50000 && p.end - g.off < 1500000) { g.end = Math.max(g.end, p.end); g.l.push(p); } else groups.push({ off: p.off, end: p.end, l: [p] });
  }
  for (const g of groups) range(url, g.off, g.end - g.off).then(r => r.arrayBuffer())
    .then(b => { for (const p of g.l) p.res(b.slice(p.off - g.off, p.end - g.off)); }, e => { for (const p of g.l) p.rej(e); });
}

// Manche Mods stecken als Datei in der Datei. Dann wird bis zur letzten gebrauchten Stelle entpackt.
const nested = (i, s) => memo('nest' + i, async () => {
  const r = await range(s.url, s.nested[0], s.nested[1]);
  const rd = r.body.pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const out = new Uint8Array(s.need); let p = 0;
  while (p < s.need) { const { done, value } = await rd.read(); if (done) break; out.set(value.subarray(0, s.need - p), p); p += value.length; }
  rd.cancel().catch(() => {});
  return out.buffer;
});

function split(ref) { ref = ref.replace(/^#/, ''); const i = ref.indexOf(':'); return i < 0 ? ['minecraft', ref] : [ref.slice(0, i), ref.slice(i + 1)]; }

const read = (ns, path) => memo(ns + ':' + path, async () => {
  if (ns === 'minecraft') return (await load(VANILLA + path)).arrayBuffer();
  const q = await sources(), key = ns + ':' + path;
  for (const i of q.ns[ns] || []) {
    const e = (await index(i))[key]; if (!e) continue;
    const s = q.src[i];
    const raw = s.nested ? (await nested(i, s)).slice(e[0], e[0] + e[1]) : await piece(s.url, e[0], e[1]);
    return e[2] ? inflate(raw) : raw;
  }
  throw new Error('Nicht im Katalog: ' + key);
});
const text = async (ns, p) => new TextDecoder().decode(await read(ns, p)).replace(/^\uFEFF/, '');

const texture = ref => memo('tex' + ref, async () => {
  const [ns, p] = split(ref);
  const bmp = await createImageBitmap(new Blob([await read(ns, `textures/${p}.png`)], { type: 'image/png' }));
  const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0);
  const h = bmp.height > bmp.width && bmp.height % bmp.width === 0 && !p.startsWith('entity/') ? bmp.width : bmp.height; // Animation: erstes Bild
  return { w: bmp.width, h, d: g.getImageData(0, 0, bmp.width, h).data };
});

/* ---------- Modelle zusammensetzen ---------- */
const FLAT = new Set(['item/generated', 'item/handheld', 'builtin/generated', 'item/handheld_rod', 'item/handheld_mace']);
const ISO = { rotation: [30, 225, 0], translation: [0, 0, 0], scale: [.625, .625, .625] };

async function model(ref) {
  const [ns, p] = split(ref);
  if (ns === 'minecraft' && p.startsWith('builtin/')) return { textures: {}, flat: p === 'builtin/generated', special: p === 'builtin/entity' };
  let j;
  // Alle Minecraft-Modelle stehen gesammelt in zwei Dateien
  const all = ns === 'minecraft' && /^(item|block)\//.exec(p)?.[1];
  try { j = all && (await memo('alle' + all, async () => (await load(`${VANILLA}models/${all}/_all.json`)).json()).catch(() => ({})))[p.slice(all.length + 1)] || JSON.parse(await text(ns, `models/${p}.json`)); }
  catch (e) { if (e instanceof SyntaxError) return { textures: {} }; throw e; }
  return resolve(j, ns === 'minecraft' && FLAT.has(p));
}
async function resolve(j, flat = false) {
  const base = j.parent ? await model(j.parent).catch(e => { if (j.elements) return { textures: {} }; throw e; }) : { textures: {} };
  const m = { ...base, textures: { ...base.textures } };
  for (const [k, v] of Object.entries(j.textures || {})) m.textures[k] = typeof v === 'string' ? v : v?.sprite;
  if (flat || /item_layers/.test(j.loader || '')) m.flat = true;
  if (j.elements) { m.elements = j.elements; m.flat = false; }
  if (typeof j.model === 'string' && /obj/.test(j.loader || '')) { m.obj = { file: j.model, flip: j.flip_v }; m.flat = false; }
  if (j.children) { m.children = await Promise.all(Object.values(j.children).map(c => resolve(c))); m.flat = false; }
  if (j.base && /separate_transforms/.test(j.loader || '')) { const b = await resolve(j.perspectives?.gui || j.base); return { ...b, gui: j.display?.gui || b.gui || m.gui }; }
  if (j.display?.gui) m.gui = j.display.gui;
  return m;
}
const tex = (m, r) => { for (let i = 0; r && r[0] === '#' && i < 12; i++) r = m.textures[r.slice(1)]; return r && r[0] !== '#' ? r : null; };
// Manche Modelle schreiben "0" statt "#0"
const texOf = (m, r) => tex(m, r && r[0] !== '#' && m.textures[r] ? '#' + r : r);

/* ---------- Items, die Minecraft per Code statt per Modell zeichnet ---------- */
// box: Position/Größe in Pixeln, Textur-Ecke (u,v) im 64er-Raster wie in den Entity-Texturen
function box([x, y, z], [w, h, d], u, v, tw, th, t = '#0', upside = false) {
  const f = (a, b, c, e) => [a / tw * 16, b / th * 16, c / tw * 16, e / th * 16];
  const side = x0 => (upside ? f(x0 + 0, v + d + h, x0, v + d) : f(x0, v + d, x0, v + d + h));
  const s = (x0, len) => { const q = side(x0); q[2] = (x0 + len) / tw * 16; if (upside) { const a = q[0]; q[0] = q[2]; q[2] = a; } return { uv: q, texture: t }; };
  return { from: [x, y, z], to: [x + w, y + h, z + d], faces: {
    east: s(u, d), north: s(u + d, w), west: s(u + d + w, d), south: s(u + 2 * d + w, w),
    up: { uv: upside ? f(u + d + w, v, u + d + 2 * w, v + d) : f(u + d, v, u + d + w, v + d), texture: t },
    down: { uv: upside ? f(u + d, v, u + d + w, v + d) : f(u + d + w, v, u + d + 2 * w, v + d), texture: t } } };
}
// Sonder-Items aus Alex's Mobs und Alex's Caves: aus wenigen Kästen nachgebaut
const ENTITY = {
  'alexsmobs:shield_of_the_deep': ['armor/shield_of_the_deep', [[[2, 2, 8], [12, 12, 1], 0, 11, 64, 64], [[5.5, 5.5, 6], [5, 5, 2], 0, 24, 64, 64]], { rotation: [15, 205, 5], scale: [1, 1, 1] }],
  'alexsmobs:transmutation_table': ['entity/farseer/transmutation_table', [[[1, 0, 1], [14, 5, 14], 0, 0, 64, 64], [[5.5, 8, 5.5], [5, 5, 5], 0, 20, 64, 64]], { ...ISO, rotation: [30, 45, 0] }],
  'alexscaves:beholder': ['entity/beholder', [[[6, 0, 6], [4, 4, 4], 20, 8, 64, 64], [[5.5, 5, 5.5], [5, 5, 5], 1, 1, 64, 64]]],
  'alexscaves:galena_gauntlet': ['entity/galena_gauntlet', [[[3.5, 3, 3.5], [9, 10, 9], 27, 31, 128, 128]]],
  'alexscaves:gobthumper': ['entity/gobthumper', [[[6, 0, 6], [4, 8, 4], 0, 12, 32, 32]]],
  'alexscaves:raygun': ['entity/raygun/raygun', [[[5, 5, 5], [6, 6, 6], 24, 23, 64, 64]]],
  'alexscaves:resistor_shield': ['entity/resistor_shield', [[[2, 1, 5], [6, 13, 6], 22, 65, 128, 128], [[8, 1, 5], [6, 13, 6], 54, 65, 128, 128]]],
  'alexscaves:shot_gum': ['entity/shot_gum', [[[3.5, 4, 3.5], [9, 11, 9], 30, 2, 128, 128], [[6, 0, 2.5], [4, 4, 11], 41, 44, 128, 128]]],
  'alexscaves:siren_light': ['entity/siren_light', [[[3, 0, 3], [10, 2, 10], 0, 0, 64, 64], [[6, 2, 6], [4, 6, 4], 0, 28, 64, 64], [[3, 8, 3], [10, 2, 10], 0, 0, 64, 64]]],
};
function special(ns, id) {
  if (ns === 'sophisticatedbackpacks' && /^(\w+_)?backpack$/.test(id)) {
    const t = id.replace(/_?backpack$/, '') || 'leather';
    return { textures: {}, children: ['base', 'straps', 'front_pouch', 'left_pouch', 'right_pouch'].map(p => ({ ref: 'sophisticatedbackpacks:block/backpack_' + p })), over: { clips: `sophisticatedbackpacks:block/${t}_clips` }, gui: { ...ISO, scale: [.9, .9, .9] } };
  }
  const flag = ns === 'supplementaries' && /^flag_(.+)$/.exec(id);
  if (flag) return { textures: { 0: 'entity/banner_base' }, gui: { rotation: [15, 25, 0], scale: [.5, .5, .5] }, elements: [
    { from: [-6, -14, 7], to: [-4, 16, 9], faces: Object.fromEntries(['north', 'south', 'east', 'west', 'up'].map(k => [k, { uv: [11, .5, 11.5, 11], texture: '#0' }])) },
    { from: [-4, 0, 7.5], to: [20, 16, 8.5], tint: DYE[flag[1]], faces: Object.fromEntries(['north', 'south', 'east', 'up', 'down'].map(k => [k, { uv: [.25, .25, 5.25, 10.25], texture: '#0' }])) }] };
  const kasten = ENTITY[ns + ':' + id];
  if (kasten) return { textures: { 0: `${ns}:${kasten[0]}` }, gui: kasten[2] || { ...ISO, rotation: [30, 45, 0], scale: [1, 1, 1] }, elements: kasten[1].map(b => box(...b)) };
  if (ns !== 'minecraft') return null;
  let m, turned = { ...ISO, rotation: [30, 45, 0] };
  const e = (elements, t, gui = turned) => ({ elements, textures: { 0: t }, gui });
  if ((m = /^(ender_|trapped_)?chest$/.exec(id))) {
    const t = 'entity/chest/' + ({ ender_: 'ender', trapped_: 'trapped' }[m[1]] || 'normal');
    return e([box([1, 0, 1], [14, 10, 14], 0, 19, 64, 64, '#0', true), box([1, 9.01, 1], [14, 5, 14], 0, 0, 64, 64, '#0', true), box([7, 7, 15], [2, 4, 1], 0, 0, 64, 64, '#0', true)], t);
  }
  if ((m = /^(?:(.+)_)?shulker_box$/.exec(id)))
    return e([box([0, 0, 0], [16, 8, 16], 0, 28, 64, 64), box([0, 4, 0], [16, 12, 16], 0, 0, 64, 64)], 'entity/shulker/shulker' + (m[1] ? '_' + m[1] : ''));
  if ((m = /^(.+)_bed$/.exec(id))) {
    const U = (a, b, c, d) => [a / 4, b / 4, c / 4, d / 4], half = (z, v) => ({ from: [0, 3, z], to: [16, 9, z + 16], faces: {
      up: { uv: U(6, v + 6, 22, v + 22), texture: '#0' }, west: { uv: U(0, v + 6, 6, v + 22), texture: '#0', rotation: 270 }, east: { uv: U(22, v + 6, 28, v + 22), texture: '#0', rotation: 90 },
      ...(v ? { south: { uv: U(22, v, 38, v + 6), texture: '#0' } } : { north: { uv: U(6, v, 22, v + 6), texture: '#0' } }) } });
    const leg = (x, z) => ({ from: [x, 0, z], to: [x + 3, 3, z + 3], faces: Object.fromEntries(['north', 'south', 'east', 'west'].map(k => [k, { uv: U(53, 3, 56, 6), texture: '#0' }])) });
    return e([half(-8, 0), half(8, 22), leg(0, -8), leg(13, -8), leg(0, 21), leg(13, 21)], 'entity/bed/' + m[1], { rotation: [30, 340, 0], scale: [.5325, .5325, .5325], translation: [2, 3, 0] });
  }
  const skull = { skeleton_skull: ['skeleton/skeleton', 32], wither_skeleton_skull: ['skeleton/wither_skeleton', 32], creeper_head: ['creeper/creeper', 32], zombie_head: ['zombie/zombie', 64], player_head: ['player/wide/steve', 64], piglin_head: ['piglin/piglin', 64], dragon_head: ['enderdragon/dragon', 256] }[id];
  if (skull && id === 'dragon_head') return e([box([0, 0, 0], [16, 16, 16], 112, 30, 256, 256), box([2, 0, -16], [12, 5, 16], 176, 44, 256, 256), box([2, 0, -16], [12, 4, 16], 176, 65, 256, 256)], 'entity/' + skull[0], { ...turned, scale: [.45, .45, .45], translation: [-2, 0, 0] });
  if (skull) return e([id === 'piglin_head' ? box([3, 4, 4], [10, 8, 8], 0, 0, 64, 64) : box([4, 4, 4], [8, 8, 8], 0, 0, 64, skull[1])], 'entity/' + skull[0], { ...turned, scale: [1, 1, 1] });
  if ((m = /^(.+)_banner$/.exec(id))) {
    const c = DYE[m[1]];
    const b = e([{ ...box([-2, -7, 7], [20, 40, 1], 0, 0, 64, 64), tint: c }, box([7, -10, 8], [2, 42, 2], 44, 0, 64, 64), box([-2, 32, 8], [20, 2, 2], 0, 42, 64, 64)], 'entity/banner_base', { rotation: [20, 25, 0], scale: [.36, .36, .36], translation: [0, -1.5, 0] });
    return b;
  }
  if (id === 'shield') return e([box([2, -3, 7], [12, 22, 1], 0, 0, 64, 64)], 'entity/shield_base_nopattern', { rotation: [15, 25, 5], scale: [.65, .65, .65], translation: [0, 0, 0] });
  if (id === 'conduit') return e([box([5, 5, 5], [6, 6, 6], 0, 0, 32, 16)], 'entity/conduit/base', { ...ISO, scale: [1.4, 1.4, 1.4] });
  if (id === 'decorated_pot') {
    const s = { uv: [1, 0, 15, 16], texture: '#1' }, t = { uv: [0, 0, 0, 0], texture: '#1' };
    return { elements: [{ from: [1, 0, 1], to: [15, 16, 15], faces: { north: s, south: s, east: s, west: s, up: { uv: [1, 1, 15, 15], texture: '#1' } } }, { from: [5, 16, 5], to: [11, 17, 11], faces: { north: s, east: s, west: s, south: s } }, { from: [4, 17, 4], to: [12, 20, 12], faces: { north: s, east: s, west: s, south: s, up: { uv: [4, 4, 12, 12], texture: '#1' } } }], textures: { 1: 'entity/decorated_pot/decorated_pot_side' }, gui: { ...ISO, scale: [.6, .6, .6], translation: [0, -1, 0] } };
  }
  if (id === 'trident') return { flat: true, textures: { layer0: 'item/trident' } };
  return null;
}

/* ---------- Farben, die das Spiel erst beim Zeichnen dazumischt ---------- */
const DYE = { white: 0xf9fffe, orange: 0xf9801d, magenta: 0xc74ebd, light_blue: 0x3ab3da, yellow: 0xfed83d, lime: 0x80c71f, pink: 0xf38baa, gray: 0x474f52, light_gray: 0x9d9d97, cyan: 0x169c9c, purple: 0x8932b8, blue: 0x3c44aa, brown: 0x835432, green: 0x5e7c16, red: 0xb02e26, black: 0x1d1d21 };
function tint(ns, id, i) {
  if (i == null || i < 0) return null;
  if (ns === 'minecraft') {
    if (/^leather_/.test(id)) return i === 0 ? 0xa06540 : null;
    if (/potion$/.test(id)) return i === 0 ? 0x385dc6 : null;
    if (id === 'tipped_arrow') return i === 0 ? 0x385dc6 : null;
    if (id === 'firework_star') return i === 1 ? 0x8a8a8a : null;
    if (id === 'wolf_armor') return null;
    if (/spawn_egg$/.test(id)) { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; const p = Object.values(DYE); return p[(i ? h >> 4 : h) % 16]; }
    if (id === 'birch_leaves') return 0x80a755; if (id === 'spruce_leaves') return 0x619961; if (id === 'mangrove_leaves') return 0x92c648;
    if (/leaves$|^vine$/.test(id)) return 0x48b518; if (id === 'lily_pad') return 0x71c35c;
    if (/grass|fern/.test(id)) return 0x7cbd6b;
    return null;
  }
  if (ns === 'create_dragons_plus' && /_dye_bucket$/.test(id)) return i === 0 ? DYE[id.replace('_dye_bucket', '')] : null;
  if (/leaves|vine|foliage/.test(id)) return 0x48b518; if (/grass|fern/.test(id)) return 0x7cbd6b;
  if (/backpack/.test(id)) return i === 0 ? 0xcc613a : i === 1 ? 0x622e1a : null;
  return null;
}

/* ---------- Zeichnen ---------- */
const rad = a => a * Math.PI / 180;
const rot = ([x, y, z], ax, a) => { const c = Math.cos(a), s = Math.sin(a); return ax === 0 ? [x, y * c - z * s, y * s + z * c] : ax === 1 ? [x * c + z * s, y, -x * s + z * c] : [x * c - y * s, x * s + y * c, z]; };
const CORNERS = (a, b) => ({
  down: [[a[0], a[1], b[2]], [a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], b[2]]], up: [[a[0], b[1], a[2]], [a[0], b[1], b[2]], [b[0], b[1], b[2]], [b[0], b[1], a[2]]],
  north: [[b[0], b[1], a[2]], [b[0], a[1], a[2]], [a[0], a[1], a[2]], [a[0], b[1], a[2]]], south: [[a[0], b[1], b[2]], [a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]]],
  west: [[a[0], b[1], a[2]], [a[0], a[1], a[2]], [a[0], a[1], b[2]], [a[0], b[1], b[2]]], east: [[b[0], b[1], b[2]], [b[0], a[1], b[2]], [b[0], a[1], a[2]], [b[0], b[1], a[2]]] });
const UV = ([x, y, z], [X, Y, Z]) => ({ down: [x, 16 - Z, X, 16 - z], up: [x, z, X, Z], north: [16 - X, 16 - Y, 16 - x, 16 - y], south: [x, 16 - Y, X, 16 - y], west: [z, 16 - Y, Z, 16 - y], east: [16 - Z, 16 - Y, 16 - z, 16 - y] });

// -> Liste von Flächen { p: [Punkte 0..16], uv: [[u,v] 0..1], tex, ti, tint }
async function faces(m) {
  const out = [];
  for (const c of m.children || []) out.push(...await faces({ ...c, textures: { ...m.textures, ...c.textures } }));
  if (m.obj) out.push(...await obj(m));
  for (const e of m.elements || []) {
    const C = CORNERS(e.from, e.to), D = UV(e.from, e.to), r = e.rotation;
    for (const [k, f] of Object.entries(e.faces || {})) {
      const t = f && C[k] && texOf(m, f.texture || ''); if (!t) continue;
      const u = f.uv || D[k], s = (f.rotation || 0) / 90;
      const p = C[k].map(v => {
        if (!r || !r.angle) return v;
        const o = r.origin || [8, 8, 8], ax = 'xyz'.indexOf(r.axis); let q = v.map((x, i) => x - o[i]);
        q = rot(q, ax, rad(r.angle));
        if (r.rescale) { const g = 1 / Math.cos(rad(Math.abs(r.angle))); q = q.map((x, i) => i === ax ? x : x * g); }
        return q.map((x, i) => x + o[i]);
      });
      out.push({ p, tex: t, ti: f.tintindex, tint: e.tint, uv: [0, 1, 2, 3].map(i => { const j = (i + s) % 4; return [(j < 2 ? u[0] : u[2]) / 16, (j === 0 || j === 3 ? u[1] : u[3]) / 16]; }) });
    }
  }
  return out;
}
async function obj(m) {
  const [ns, p] = split(m.obj.file), src = await text(ns, p), mats = {}, V = [], T = [], out = [];
  const lib = /^mtllib\s+(.+)$/m.exec(src)?.[1].trim();
  if (lib) try {
    const mp = lib.includes(':') ? split(lib) : [ns, p.replace(/[^/]+$/, lib)];
    let cur; for (const l of (await text(...mp)).split(/\r?\n/)) { const [a, b] = l.trim().split(/\s+/); if (a === 'newmtl') cur = b; if (a === 'map_Kd') mats[cur] = b; }
  } catch { /* ohne Materialdatei: Partikel-Textur */ }
  let mat;
  for (const l of src.split(/\r?\n/)) {
    const a = l.trim().split(/\s+/);
    if (a[0] === 'v') V.push(a.slice(1, 4).map(x => x * 16)); else if (a[0] === 'vt') T.push([+a[1], m.obj.flip ? 1 - a[2] : +a[2]]);
    else if (a[0] === 'usemtl') mat = a[1];
    else if (a[0] === 'f') {
      const t = texOf(m, mats[mat] || '#particle') || texOf(m, '#particle'); if (!t) continue;
      const c = a.slice(1).map(x => x.split('/')), at = (A, i) => A[i > 0 ? i - 1 : A.length + +i];
      for (let i = 1; i + 1 < c.length; i++) { const q = [c[0], c[i], c[i + 1]]; out.push({ p: q.map(x => at(V, +x[0])), uv: q.map(x => at(T, +x[1]) || [0, 0]), tex: t }); }
    }
  }
  return out;
}

async function render3d(m, ns, id) {
  const fs = await faces(m); if (!fs.length) return null;
  const g = m.gui || {}, R = g.rotation || [0, 0, 0], S = g.scale || [1, 1, 1], O = g.translation || [0, 0, 0];
  const texs = {}; await Promise.all([...new Set(fs.map(f => f.tex))].map(async t => { try { texs[t] = await texture(t); } catch { /* fehlt */ } }));
  const px = new Uint8ClampedArray(N * N * 4), zb = new Float32Array(N * N).fill(-1e9);
  const quads = [];
  for (const f of fs) {
    const t = texs[f.tex]; if (!t) continue;
    const P = f.p.map(v => { let q = v.map((x, i) => (x - 8) * S[i]); q = rot(q, 2, rad(R[2])); q = rot(q, 1, rad(R[1])); q = rot(q, 0, rad(R[0])); return q.map((x, i) => x + O[i]); });
    const a = P[1].map((x, i) => x - P[0][i]), b = P[2].map((x, i) => x - P[0][i]);
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], L = Math.hypot(...n) || 1;
    if (n[2] / L < 1e-4) continue;                       // Rückseite
    const light = Math.min(1, .5 + .5 * Math.max(0, n[1] / L) + .32 * Math.max(0, -n[0] / L) + .18 * Math.max(0, n[2] / L));
    quads.push({ P, uv: f.uv, t, light, c: f.tint ?? tint(ns, id, f.ti) });
  }
  if (!quads.length) return null;
  // Große Sachen (z. B. Wasserrad) in den Slot einpassen, Entity-Modelle mittig setzen
  let lo = [1e9, 1e9], hi = [-1e9, -1e9];
  for (const q of quads) for (const p of q.P) for (const i of [0, 1]) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1]), out = Math.max(-lo[0], -lo[1], hi[0], hi[1]) > 8.01;
  const k = span > 15.6 ? 15.6 / span : span < 9 ? 9 / Math.max(span, 1) : 1, cx = out || k !== 1 ? (lo[0] + hi[0]) / 2 : 0, cy = out || k !== 1 ? (lo[1] + hi[1]) / 2 : 0;
  const U = N / 16;
  for (const q of quads) {
    const s = q.P.map(p => [N / 2 + (p[0] - cx) * k * U, N / 2 - (p[1] - cy) * k * U, p[2]]);
    const cr = q.c == null ? [1, 1, 1] : [(q.c >> 16 & 255) / 255, (q.c >> 8 & 255) / 255, (q.c & 255) / 255];
    for (let i = 1; i + 1 < s.length; i++) tri([s[0], s[i], s[i + 1]], [q.uv[0], q.uv[i], q.uv[i + 1]], q.t, q.light, cr, px, zb);
  }
  return px;
}
function tri([a, b, c], [ua, ub, uc], t, l, cr, px, zb) {
  const A = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(A) < 1e-6) return;
  const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(N - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
  const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(N - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const X = x + .5, Y = y + .5;
    const w1 = ((X - a[0]) * (c[1] - a[1]) - (Y - a[1]) * (c[0] - a[0])) / A, w2 = ((b[0] - a[0]) * (Y - a[1]) - (b[1] - a[1]) * (X - a[0])) / A, w0 = 1 - w1 - w2;
    if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
    const z = w0 * a[2] + w1 * b[2] + w2 * c[2], i = y * N + x; if (z < zb[i] - 1e-4) continue;
    let u = w0 * ua[0] + w1 * ub[0] + w2 * uc[0], v = w0 * ua[1] + w1 * ub[1] + w2 * uc[1];
    const tx = Math.min(t.w - 1, Math.max(0, Math.floor(u * t.w - 1e-6 + 2e-6 * (u < 1)))), ty = Math.min(t.h - 1, Math.max(0, Math.floor(v * t.h))), j = (ty * t.w + tx) * 4, al = t.d[j + 3];
    if (al < 26) continue;
    const o = i * 4;
    if (al < 250 && px[o + 3]) { const f = al / 255; for (let n = 0; n < 3; n++) px[o + n] = px[o + n] * (1 - f) + t.d[j + n] * l * cr[n] * f; continue; }
    zb[i] = z; for (let n = 0; n < 3; n++) px[o + n] = t.d[j + n] * l * cr[n]; px[o + 3] = al;
  }
}
async function render2d(m, ns, id) {
  const px = new Uint8ClampedArray(N * N * 4); let any = false;
  for (let i = 0; i < 6; i++) {
    const r = texOf(m, '#layer' + i); if (!r) break;
    let t; try { t = await texture(r); } catch { continue; }
    any = true; const c = tint(ns, id, i), cr = c == null ? [1, 1, 1] : [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const j = (Math.floor(y / N * t.h) * t.w + Math.floor(x / N * t.w)) * 4, a = t.d[j + 3] / 255; if (!a) continue;
      const o = (y * N + x) * 4, b = px[o + 3] / 255, q = a + b * (1 - a);
      for (let n = 0; n < 3; n++) px[o + n] = (t.d[j + n] * cr[n] * a + px[o + n] * b * (1 - a)) / q; px[o + 3] = q * 255;
    }
  }
  return any ? px : null;
}
// Items, deren Bild in der Mod-Datei unter einem anderen Namen liegt
const ANDERS = { spring_launcher_head: 'block/spring_launcher_head', };
const FLACH = { lunch_basket: 'item/lunch_basket', altimeter: 'item/altimeter/altimeter', blackboard: 'block/blackboard' };
const flachAus = (ns, s) => Object.fromEntries(s.split(' ').map(x => { const [a, b] = x.split('='); return [`${ns}:${a}`, `${ns}:${b || 'item/' + a}`]; }));
const FLACH2 = { ...flachAus('alexsmobs', 'falconry_glove mysterious_worm shattered_dimensional_carver=item/dimensional_carver skelewag_sword stink_ray vine_lasso'),
  ...flachAus('alexscaves', 'cave_map dreadbow extinction_spear frostmint_spear limestone_spear ortholance primitive_club sea_staff sugar_staff copper_valve=block/copper_valve'), ...flachAus('artifacts', 'umbrella=item/umbrella_gui') };
// Mods, deren Bilder nicht weitergegeben werden dürfen: Hier steht ein ähnliches Item als Bild
const ersatz = (ns, s) => Object.fromEntries(s.split(' ').map(x => { const [a, b] = x.split('='); return [`${ns}:${a}`, b]; }));
const STATT = { ...ersatz('alexsdelight', 'acacia_blossom_soup=farmersdelight:pumpkin_soup bison_burger=farmersdelight:hamburger bison_mince=farmersdelight:minced_beef bison_patty=farmersdelight:beef_patty bunfungus_sandwich=farmersdelight:chicken_sandwich cooked_bison=minecraft:cooked_beef cooked_bunfungus=minecraft:cooked_rabbit cooked_bunfungus_drumstick=farmersdelight:cooked_chicken_cuts cooked_catfish_slice=farmersdelight:cooked_cod_slice cooked_centipede_leg=alexsmobs:centipede_leg cooked_kangaroo_shank=alexsmobs:cooked_kangaroo_meat cooked_loose_moose_rib=alexsmobs:cooked_moose_ribs gongylidia_bruschetta=farmersdelight:bacon_sandwich kangaroo_pasta=farmersdelight:pasta_with_meatballs kangaroo_shank=alexsmobs:kangaroo_meat kangaroo_stew=farmersdelight:beef_stew lobster_pasta=farmersdelight:squid_ink_pasta loose_moose_rib=alexsmobs:moose_ribs maggot_salad=farmersdelight:mixed_salad raw_bison=minecraft:beef raw_bunfungus=minecraft:rabbit raw_bunfungus_drumstick=farmersdelight:chicken_cuts raw_catfish_slice=farmersdelight:cod_slice'),
  ...ersatz('katcraft_pizza', 'baking_stone=minecraft:smooth_stone_slab burnt_slice=minecraft:charcoal cheese_portion=farmersdelight_extended:fresh_cheese cheese_wheel=farmersdelight_extended:fresh_cheese raw_pizza=farmersdelight:wheat_dough slice=farmersdelight:apple_pie_slice'),
  'someassemblyrequired:sandwich': 'farmersdelight:egg_sandwich', 'sophisticatedcore:xp_bucket': 'create_enchantment_industry:experience_bucket', 'sliceanddice:fertilizer_bucket': 'minecraft:milk_bucket' };
async function render(key) {
  if (STATT[key]) return render(STATT[key]);
  const [ns, id] = split(key), sup = ns === 'supplementaries';
  let m = special(ns, id) || (FLACH2[key] && { flat: true, textures: { layer0: FLACH2[key] } }) || (key === 'create_connected:kinetic_battery' && await model(key.replace(':', ':item/') + '_level_0')) || (sup && FLACH[id] && { flat: true, textures: { layer0: `${ns}:${FLACH[id]}` } }) || (sup && ANDERS[id] && await model(`${ns}:${ANDERS[id]}`)) || await model(`${ns}:item/${id}`);
  if (m.over) m.children = await Promise.all(m.children.map(async c => { const x = await model(c.ref); return { ...x, textures: { ...x.textures, ...m.over } }; }));
  let px = m.flat || (!m.elements && !m.obj && !m.children) ? await render2d(m, ns, id) : await render3d(m, ns, id);
  if (!px) { const t = texOf(m, '#particle') || Object.values(m.textures).map(x => texOf(m, x)).find(Boolean); if (t) px = await render2d({ textures: { layer0: t } }, ns, id); }
  if (!px) throw new Error('Kein Bild für ' + key);
  const c = document.createElement('canvas'); c.width = c.height = N; c.getContext('2d').putImageData(new ImageData(px, N, N), 0, 0);
  const d = document.createElement('canvas'); d.width = d.height = SIZE; const g = d.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, SIZE, SIZE);
  return d.toDataURL('image/png');
}

/* ---------- Anbindung an die Seite ---------- */
const ready = new Map(), wait = [], jobs = new Map(); let busy = 0;
const store = key => (/_bed$|:(ender_|trapped_)?chest$/.test(key) ? 'v4' : VERSION) + key;
function pump() { while (busy < 40 && wait.length) { const j = wait.pop(); busy++; j().finally(() => { busy--; pump(); }); } }
export function icon(key) {
  if (ready.has(key)) return Promise.resolve(ready.get(key));
  if (!jobs.has(key)) jobs.set(key, kvGet(store(key)).then(u => u || new Promise((res, rej) => {
    wait.push(() => render(key).then(u => { kvSet(store(key), u); res(u); }, rej)); pump();
  })).then(u => { ready.set(key, u); jobs.delete(key); return u; }, e => { jobs.delete(key); throw e; }));
  return jobs.get(key);
}
// Malt in ruhigen Momenten schon die nächsten Bilder, damit sie beim Scrollen da sind
let warm = 0;
export async function vorladen(keys) {
  const me = ++warm; await new Promise(r => setTimeout(r, 2500));
  if (navigator.connection?.saveData) return;
  for (let i = 0; i < keys.length; i += 12) {
    while (me === warm && (busy || document.hidden)) await new Promise(r => setTimeout(r, 400));
    if (me !== warm) return;
    await Promise.allSettled(keys.slice(i, i + 12).filter(k => k && !direct(k) && !ready.has(k)).map(icon));
    await new Promise(r => setTimeout(r, 60));
  }
}
export const direct = s => /^(https:\/\/|data:image\/(png|webp|jpeg);base64,)/.test(s || '');
export const cached = key => direct(key) ? key : ready.get(key);

const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); fill(e.target); } }, { rootMargin: '900px' });
async function fill(img) {
  const k = img.dataset.icon;
  try { const u = await icon(k); if (img.dataset.icon === k) { img.src = u; img.classList.remove('leer'); } }
  catch (e) {
    // Netz-Aussetzer: nach kurzer Pause nochmal versuchen
    const n = +img.dataset.versuch || 0;
    if (n < 2 && img.isConnected && !/Kein Bild|Nicht im Katalog/.test(e.message)) { img.dataset.versuch = n + 1; setTimeout(() => fill(img), 4000 * (n + 1)); return; }
    console.debug(e.message); img.classList.add('fehlt');
  }
}
// Füllt alle <img data-icon="create:cogwheel"> unterhalb von root, sobald sie sichtbar werden
export function hydrate(root = document) {
  for (const img of root.querySelectorAll('img[data-icon]:not([data-on])')) { img.dataset.on = 1; if (!img.getAttribute('src')) { img.classList.add('leer'); io.observe(img); } }
}
