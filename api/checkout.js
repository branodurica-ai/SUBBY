/* Predplatné SUBBY: otvorí platbu v Stripe (prvé predplatné) alebo zmení balík existujúceho predplatného. Len majiteľ firmy. */
const { db, whoIs, json } = require('./_lib');
const { stripe } = require('./_stripe');
const P = require('../plans.js');

async function cenaId(plan, iv) {
  const p = P.byId(plan); if (!p) throw Object.assign(new Error('Neznámy balík'), { code: 400 });
  const centy = Math.round((iv === 'rocne' ? P.rocne(p) : p.cena) * 100), key = 'subby_' + p.id + '_' + iv + '_' + centy;
  const L = await stripe('GET', 'prices?active=true&lookup_keys[]=' + encodeURIComponent(key));
  if (L.data && L.data[0]) return L.data[0].id;
  const pr = await stripe('POST', 'prices', { currency: 'eur', unit_amount: centy, lookup_key: key, tax_behavior: 'exclusive',
    recurring: { interval: iv === 'rocne' ? 'year' : 'month' }, product_data: { name: 'SUBBY ' + p.nazov + (iv === 'rocne' ? ' (ročne)' : ' (mesačne)'), metadata: { plan: p.id } }, metadata: { plan: p.id, interval: iv } });
  return pr.id;
}

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return json(res, 405, {});
    const ja = await whoIs(req);
    if (ja.role !== 'owner') return json(res, 403, { error: 'Predplatné môže meniť iba majiteľ firmy.' });
    const body = typeof req.body === 'object' && req.body ? req.body : JSON.parse(req.body || '{}');
    const plan = String(body.plan || ''), iv = body.interval === 'rocne' ? 'rocne' : 'mesacne', p = P.byId(plan);
    if (!p) return json(res, 400, { error: 'Neznámy balík.' });

    const D = db(), BR = D.doc('billing/' + ja.firm), b = (await BR.get()).data() || {}, fd = (await D.doc('firms/' + ja.firm).get()).data() || {};
    const aktiv = (await D.collection('users').where('firm', '==', ja.firm).where('role', '==', 'worker').get()).docs.filter(d => !d.data().archiv).length;
    if (aktiv > p.limit) return json(res, 400, { error: 'Máte ' + aktiv + ' aktívnych pracovníkov, balík ' + p.nazov + ' povoľuje ' + p.limit + '.' });
    const price = await cenaId(plan, iv);
    const base = 'https://' + (req.headers['x-forwarded-host'] || req.headers.host || 'subby.eu');

    // Už platí – zmena balíka bez novej platby (doplatok/preplatok sa zúčtuje v ďalšej faktúre).
    if (b.stripeSub && ['active', 'past_due'].includes(b.status)) {
      const sub = await stripe('GET', 'subscriptions/' + b.stripeSub);
      if (sub && sub.status !== 'canceled' && sub.items && sub.items.data[0]) {
        await stripe('POST', 'subscriptions/' + b.stripeSub, { items: [{ id: sub.items.data[0].id, price }], proration_behavior: 'create_prorations', cancel_at_period_end: 'false', metadata: { firm: ja.firm, plan, interval: iv } });
        return json(res, 200, { url: base + '/app/#predplatne', zmenene: true });
      }
    }

    let cus = b.stripeCustomer;
    if (!cus) {
      const c = await stripe('POST', 'customers', { name: fd.nazov || '', email: ja.email || undefined, metadata: { firm: ja.firm }, preferred_locales: ['sk'] });
      cus = c.id; await BR.set({ stripeCustomer: cus }, { merge: true });
    }
    const dan = process.env.STRIPE_TAX !== '0';
    const s = await stripe('POST', 'checkout/sessions', {
      mode: 'subscription', customer: cus, client_reference_id: ja.firm, locale: 'sk',
      line_items: [{ price, quantity: 1 }],
      subscription_data: { metadata: { firm: ja.firm, plan, interval: iv } }, metadata: { firm: ja.firm, plan, interval: iv },
      allow_promotion_codes: 'true', billing_address_collection: 'required', tax_id_collection: { enabled: 'true' },
      customer_update: { name: 'auto', address: 'auto' }, automatic_tax: dan ? { enabled: 'true' } : undefined,
      success_url: base + '/app/#predplatne', cancel_url: base + '/app/#predplatne'
    });
    return json(res, 200, { url: s.url });
  } catch (e) { return json(res, e.code && e.code < 600 ? e.code : 500, { error: e.message }); }
};
