/* Vedenie firmy pripojí / odpojí svoju e-mailovú schránku. Heslo sa ukladá šifrované, appka ho nikdy nedostane späť. */
const { db, whoIs, json } = require('./_lib');
const { zasifruj, over, synchronizuj } = require('./_imap');
module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return json(res, 405, {});
    const ja = await whoIs(req);
    if (!['owner', 'admin'].includes(ja.role)) return json(res, 403, { chyba: 'Len pre vedenie firmy' });
    const b = typeof req.body === 'object' && req.body ? req.body : JSON.parse(req.body || '{}');
    const F = db().doc('firms/' + ja.firm), R = db().doc('imap/' + ja.firm);
    if (b.akcia === 'odpojit') { await R.delete(); await F.set({ mailImap: null }, { merge: true }); return json(res, 200, { ok: true }); }
    if (b.akcia === 'pripojit') {
      const email = String(b.email || '').trim().toLowerCase(), pass = String(b.heslo || '');
      if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email) || !pass) return json(res, 400, { chyba: 'Zadajte e-mail a heslo.' });
      const c = await over(email, pass, String(b.host || '').trim());
      await R.set({ user: email, host: c.host, port: c.port, secure: c.secure, sent: c.sent, enc: zasifruj(pass), stav: {}, pripojil: ja.uid, kedy: new Date().toISOString() });
      const pub = { user: email, host: c.host, sent: !!c.sent, pripojene: new Date().toISOString(), stavOk: true, spracovane: 0 };
      await F.set({ mailImap: pub }, { merge: true });
      const r = await synchronizuj(ja.firm, { limit: 6, casDo: Date.now() + 25000 });
      return json(res, 200, { ok: true, mailImap: Object.assign(pub, r) });
    }
    return json(res, 400, { chyba: 'Neznáma akcia' });
  } catch (e) { return json(res, e.code || 500, { chyba: e.message }); }
};
module.exports.config = { maxDuration: 60 };
