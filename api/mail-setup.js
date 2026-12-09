/* Vedenie firmy: vytvorí adresu „firma@in.subby.eu“ a uloží povolených odosielateľov. */
const { db, whoIs, maAI, slug, json, DOMENA } = require('./_lib');

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return json(res, 405, { chyba: 'Len POST' });
    const ja = await whoIs(req);
    if (!['owner', 'admin'].includes(ja.role)) return json(res, 403, { chyba: 'Len pre vedenie firmy' });
    const body = typeof req.body === 'object' && req.body ? req.body : JSON.parse(req.body || '{}');
    const F = db().doc('firms/' + ja.firm), fd = (await F.get()).data() || {};
    let mail = fd.mail || {};

    if (body.akcia === 'vytvor' && !mail.alias) {
      const base = slug(fd.nazov);
      let alias = '';
      for (let i = 0; i < 50 && !alias; i++) {
        const a = i ? base + '-' + (i + 1) : base;
        const ref = db().doc('mail_alias/' + a);
        await db().runTransaction(async tx => { if (!(await tx.get(ref)).exists) { tx.set(ref, { firm: ja.firm, vytvoril: ja.uid, kedy: new Date().toISOString() }); alias = a; } });
      }
      if (!alias) return json(res, 500, { chyba: 'Nepodarilo sa vytvoriť adresu' });
      mail = Object.assign({}, mail, { alias, adresa: alias + '@' + DOMENA, povoleni: mail.povoleni || [], vytvorene: new Date().toISOString() });
      await F.set({ mail }, { merge: true });
    }
    if (body.akcia === 'povoleni' && Array.isArray(body.povoleni)) {
      const p = [...new Set(body.povoleni.map(x => String(x).trim().toLowerCase()).filter(x => /^@?[^\s@]+(@[^\s@]+)?\.[a-z]{2,}$/.test(x)))].slice(0, 50);
      mail = Object.assign({}, mail, { povoleni: p });
      await F.set({ mail }, { merge: true });
    }
    return json(res, 200, { mail, ai: await maAI(ja.firm) });
  } catch (e) { return json(res, e.code || 500, { chyba: e.message }); }
};
