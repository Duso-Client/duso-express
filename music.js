// Shop offen: Fahrstuhlmusik. Shop zu: Grillen. Dazu Sounds. Musik und Sounds erzeugt der Browser live.
// grillen.mp3 ist eine echte Aufnahme: "Night Ambience w/ Crickets" von clif_creates, https://freesound.org/s/253664 (CC0, frei benutzbar)
const V = { musik: 4, toene: 16 };   // feste Lautstärke, 0 bis 100: beides ganz leise
const mv = () => V.musik / 100 * 1.1;

let ac, out, mus, gri, timer, dunkel, next = 0, step = 0;
const hz = m => 440 * 2 ** ((m - 69) / 12);

function start() {
  if (ac) return;
  ac = new AudioContext();
  const comp = ac.createDynamicsCompressor(); comp.connect(ac.destination);
  out = ac.createGain(); out.gain.value = V.toene / 100 * .9; out.connect(comp);
  mus = ac.createGain(); mus.gain.value = 0;
  const warm = ac.createBiquadFilter(); warm.type = 'lowpass'; warm.frequency.value = 2600; mus.connect(warm); warm.connect(comp);
  gri = ac.createGain(); gri.gain.value = 0;
  let z = gri; for (const f of [900, 1300]) { const h = ac.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = f; z.connect(h); z = h; } z.connect(comp);   // ohne Stadtrauschen, nur Grillen
  // kleiner Hall
  const len = ac.sampleRate * 1.6, ir = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
  const rev = ac.createConvolver(), wet = ac.createGain(); rev.buffer = ir; wet.gain.value = .22; warm.connect(rev); out.connect(rev); rev.connect(wet); wet.connect(comp);
}
function tone(m, t, dur, vol, { type = 'sine', to = out, a = .008, over = 0 } = {}) {
  const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(.0008, t + dur); g.connect(to);
  const o = ac.createOscillator(); o.type = type; o.frequency.value = hz(m); o.connect(g); o.start(t); o.stop(t + dur + .05);
  if (over) { const p = ac.createOscillator(), q = ac.createGain(); p.frequency.value = hz(m) * 4; q.gain.setValueAtTime(over * vol, t); q.gain.exponentialRampToValueAtTime(.0005, t + dur * .35); p.connect(q); q.connect(to); p.start(t); p.stop(t + dur * .4); }
}
let noise;
function hiss(t, dur, vol, f, to) {
  noise ||= (() => { const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; })();
  const s = ac.createBufferSource(), g = ac.createGain(), b = ac.createBiquadFilter(); s.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0005, t + dur);
  s.connect(b); b.connect(g); g.connect(to); s.start(t, Math.random() * .5); s.stop(t + dur);
}

// 16 Takte langsamer Bossa. Akkorde: [Bass, Töne]. Melodie: Achtel, 0 = Pause
const CH = { F: [41, [57, 60, 64, 67]], Em: [40, [55, 59, 62, 66]], A: [45, [55, 61, 64, 71]], Dm: [38, [57, 60, 65, 69]], G: [43, [57, 59, 65, 71]], C: [36, [55, 59, 64, 67]], Am: [45, [55, 60, 64, 71]], Bb: [46, [57, 62, 65, 69]] };
const SONG = ['F', 'F', 'Em', 'A', 'Dm', 'G', 'C', 'C', 'F', 'Bb', 'Em', 'Am', 'Dm', 'G', 'C', 'G'];
const MEL = [
  72, 0, 0, 76, 0, 79, 0, 0, 77, 0, 76, 0, 72, 0, 0, 0, 74, 0, 0, 78, 0, 76, 0, 74, 73, 0, 0, 76, 0, 0, 0, 0,
  77, 0, 0, 74, 0, 77, 0, 81, 79, 0, 77, 0, 74, 0, 0, 0, 76, 0, 0, 79, 0, 83, 0, 0, 79, 0, 0, 0, 0, 0, 0, 0,
  81, 0, 0, 79, 0, 76, 0, 72, 74, 0, 0, 77, 0, 0, 74, 0, 79, 0, 78, 0, 76, 0, 74, 0, 72, 0, 0, 71, 0, 72, 0, 0,
  77, 0, 76, 0, 74, 0, 72, 0, 71, 0, 0, 74, 0, 79, 0, 0, 76, 0, 0, 74, 0, 72, 0, 0, 0, 0, 0, 0, 67, 0, 71, 0];
const E = 60 / 92 / 2;
function sched() {
  while (next < ac.currentTime + .6) {
    const i = step % 128, s = i % 8, [b, c] = CH[SONG[i >> 3]], t = next + (s % 2 ? E * .12 : 0);
    if (s === 0 || s === 4) tone(b + (s === 4 ? 7 : 0), t, E * 3.4, .3, { type: 'triangle', to: mus }); else if (s === 3 || s === 7) tone(b + (s === 7 ? 12 : 7), t, E * 1.2, .16, { type: 'triangle', to: mus });
    if ([0, 3, 6].includes(s)) for (const n of c) tone(n, t + Math.random() * .012, E * (s ? 2.2 : 3.2), .055, { to: mus, over: .25 });
    if (MEL[i]) tone(MEL[i], t, 1.5, .13, { to: mus, over: .4 });
    hiss(t, s % 2 ? .05 : .09, s % 4 === 2 ? .05 : .022, 7000, mus);
    next += E; step++;
  }
}
// Die Aufnahme läuft ohne Pause: Kurz vor dem Ende blendet sie weich in den nächsten Durchlauf über
const BLENDE = 4, AB = 1;
let aufnahme, laden, weiter = 0;
const holen = () => laden ||= fetch('grillen.mp3').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(a => ac.decodeAudioData(a)).then(x => { aufnahme = x; if (dunkel && timer) zirpen(); }).catch(() => setTimeout(() => { laden = null; }, 20000));
export function zirpen(c = ac, ziel = gri, bis = c.currentTime + .6, b = aufnahme) {
  if (!b) { holen(); return; }
  while (weiter < bis) {
    const neu = weiter < c.currentTime, t = Math.max(weiter, c.currentTime + .02), d = b.duration - AB, ein = neu ? .15 : BLENDE, q = c.createBufferSource(), g = c.createGain(), n = 32;
    const auf = Float32Array.from({ length: n }, (_, i) => Math.sin(i / (n - 1) * Math.PI / 2));
    q.buffer = b; g.gain.setValueAtTime(0, t); g.gain.setValueCurveAtTime(auf, t, ein); g.gain.setValueCurveAtTime(auf.slice().reverse(), t + d - BLENDE, BLENDE);
    q.connect(g); g.connect(ziel); q.start(t, AB); q.stop(t + d); weiter = t + d - BLENDE;
  }
}
// Hat der Shop zu, zirpen die Grillen. Öffnet er, kommt sofort die Musik
let auf = true;
const stille = () => !auf;
export function offen(b) { auf = !!b; if (ac && timer && stille() !== dunkel) music(); }
function tick() { if (stille() !== dunkel) return music(); dunkel ? zirpen() : sched(); }
function music() {
  clearInterval(timer); if (!ac) return;
  timer = 0; const go = V.musik > 0 && !document.hidden && document.hasFocus();   // aus, sobald man in einem anderen Fenster ist, z. B. im Spiel
  mus.gain.cancelScheduledValues(ac.currentTime); dunkel = stille(); mus.gain.setTargetAtTime(go && !dunkel ? mv() : 0, ac.currentTime, go && !dunkel ? .06 : .05);
  gri.gain.cancelScheduledValues(ac.currentTime); gri.gain.setTargetAtTime(go && dunkel ? mv() * 15 : 0, ac.currentTime, go && dunkel ? .06 : .05);
  if (go) { next = Math.max(next, ac.currentTime + .03); timer = setInterval(tick, 180); tick(); }
}

export function play(k) {
  if (!ac || !V.toene) return;
  if (ac.state !== 'running') { ac.resume(); return; }   // sonst käme alles Verpasste auf einmal beim nächsten Klick
  const t = ac.currentTime + .02;
  out.gain.setValueAtTime(V.toene / 100 * .9 * (document.hasFocus() ? 1 : 2), ac.currentTime);   // im Spiel etwas lauter, sonst geht es unter
  if (k === 'pop') { tone(76, t, .12, .3, { type: 'triangle' }); tone(83, t + .05, .16, .26, { type: 'triangle' }); }
  if (k === 'nachricht') { tone(79, t, .5, .25, { over: .4 }); tone(84, t + .13, .7, .25, { over: .4 }); }
  if (k === 'bestellt') {
    if (V.musik && !dunkel && timer) { mus.gain.cancelScheduledValues(t); mus.gain.setTargetAtTime(mv() * .15, t, .1); mus.gain.setTargetAtTime(mv(), t + 2.6, 1); }   // Musik kurz leiser
    tone(88, t, 1.4, .3, { over: .5 }); tone(84, t + .32, 1.6, .3, { over: .5 });                                                          // Fahrstuhl: Ding-Dong
    [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => { tone(n, t + .85 + i * .075, .7, .2, { type: 'triangle' }); tone(n + 12, t + .85 + i * .075, .5, .07, { over: .5 }); });
    for (const n of [48, 60, 67, 72, 76, 83, 88]) tone(n, t + 1.45, 2.4, .13, { type: n < 60 ? 'triangle' : 'sine', over: .3, a: .02 });
    for (let i = 0; i < 9; i++) tone(91 + [0, 5, 9, 12, 4, 7, 2, 14, 16][i], t + 1.6 + i * .09, .5, .05);
  }
}
// Browser erlauben Ton erst nach dem ersten Klick
function wake() { start(); ac.resume().then(music).then(() => setTimeout(holen, 2000)); removeEventListener('pointerdown', wake); removeEventListener('keydown', wake); }
addEventListener('pointerdown', wake); addEventListener('keydown', wake);
// Kennt der Browser den Shop schon, erlaubt er Ton oft auch ohne Klick. Dann kommt das Bing auch gleich nach einem Neuladen
start(); if (ac.state === 'running') wake(); else ac.onstatechange = () => { if (ac.state === 'running') { ac.onstatechange = null; wake(); } };
document.addEventListener('visibilitychange', music);
addEventListener('blur', music); addEventListener('focus', music);
