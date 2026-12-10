/* Zabezpečený portál Stripe: karta, faktúry, zrušenie predplatného. Len majiteľ firmy. */
const { db, whoIs, json } = require('./_lib');
const { stripe } = require('./_stripe');

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return json(res, 405, {});
    const ja = await whoIs(req);
    if (ja.role !== 'owner') return json(res, 403, { error: 'Iba majiteľ firmy.' });
    const b = (await db().doc('billing/' + ja.firm).get()).data() || {};
    if (!b.stripeCustomer) return json(res, 400, { error: 'Portál je dostupný po prvej platbe.' });
    const base = 'https://' + (req.headers['x-forwarded-host'] || req.headers.host || 'subby.eu');
    const s = await stripe('POST', 'billing_portal/sessions', { customer: b.stripeCustomer, return_url: base + '/app/#predplatne', locale: 'sk' });
    return json(res, 200, { url: s.url });
  } catch (e) { return json(res, e.code && e.code < 600 ? e.code : 500, { error: e.message }); }
};
