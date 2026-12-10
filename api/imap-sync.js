/* Kontrola pripojených schránok: denne cez Vercel Cron (všetky firmy) a pri otvorení appky (jedna firma). */
const { db, whoIs, json } = require('./_lib');
const { synchronizuj } = require('./_imap');
module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const cron = String(req.headers['user-agent'] || '').includes('vercel-cron') || (process.env.CRON_SECRET && req.headers.authorization === 'Bearer ' + process.env.CRON_SECRET);
      if (!cron) return json(res, 401, {});
      const firmy = (await db().collection('imap').get()).docs.map(d => d.id), casDo = Date.now() + 50000, out = {};
      for (const f of firmy) { if (Date.now() > casDo) break; out[f] = await synchronizuj(f, { limit: 10, casDo }); }
      return json(res, 200, out);
    }
    if (req.method !== 'POST') return json(res, 405, {});
    const ja = await whoIs(req);
    if (!['owner', 'admin'].includes(ja.role)) return json(res, 403, {});
    const pub = ((await db().doc('firms/' + ja.firm).get()).data() || {}).mailImap;
    if (!pub) return json(res, 200, { ok: false });
    const b = typeof req.body === 'object' && req.body ? req.body : {};
    if (!b.hned && pub.posledna && Date.now() - Date.parse(pub.posledna) < 10 * 60000) return json(res, 200, { ok: true, preskocene: true });
    return json(res, 200, Object.assign({ ok: true }, await synchronizuj(ja.firm, { limit: 12, casDo: Date.now() + 45000 })));
  } catch (e) { return json(res, e.code || 500, { chyba: e.message }); }
};
module.exports.config = { maxDuration: 60 };
