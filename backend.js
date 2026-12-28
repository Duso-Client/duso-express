import cfg from './config.js';

const url = cfg.url.trim().replace(/\/+$/, ''), key = cfg.key.trim();
export const demo = !url || !key;

let demoDb;
async function openDemo() {
  const cdn = 'https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.6.4/dist/';
  const [{ PGlite }, { pgcrypto }, sql] = await Promise.all([import(cdn + 'index.js'), import(cdn + 'contrib/pgcrypto.js'), fetch('schema.sql').then(r => r.text())]);
  const db = new PGlite({ dataDir: 'idb://duso-express-demo', extensions: { pgcrypto } });
  await db.exec(`do $$ begin create role anon; create role authenticated; exception when duplicate_object then null; end $$;`);
  await db.exec(sql);
  await db.exec('set role anon');
  return db;
}

// Ruft eine duso_...-Funktion in der Datenbank auf
export async function rpc(fn, args = {}) {
  if (demo) {
    const db = await (demoDb ??= openDemo()), k = Object.keys(args);
    const r = await db.query(`select public.${fn}(${k.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as r`, Object.values(args));
    return r.rows[0].r;
  }
  let r;
  try {
    r = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  } catch { throw new Error('Keine Verbindung zum Shop. Prüf dein Internet.'); }
  const t = await r.text();
  let j = null; try { j = t ? JSON.parse(t) : null; } catch { /* keine JSON-Antwort */ }
  if (!r.ok) {
    if (j?.code === 'P0001') throw new Error(j.message);          // Meldung aus der Datenbank, für Menschen geschrieben
    console.error(fn, r.status, t);
    throw new Error(r.status === 404 ? 'Die Datenbank ist noch nicht eingerichtet (schema.sql ausführen).' : 'Da ging was schief (Fehler ' + r.status + ').');
  }
  return j;
}
