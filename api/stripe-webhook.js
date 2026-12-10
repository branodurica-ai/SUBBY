/* Udalosti zo Stripe → stav predplatného firmy v billing/{firm}. Podpis sa overuje kľúčom STRIPE_WEBHOOK_SECRET. */
const { admin, db, json, rawBody } = require('./_lib');
const { stripe, overPodpis } = require('./_stripe');
const T = sec => sec ? admin.firestore.Timestamp.fromMillis(sec * 1000) : null;
const GRACE_DNI = 7;

async function zapisSub(sub, firmHint) {
  const D = db();
  let firm = (sub.metadata && sub.metadata.firm) || firmHint || '';
  if (!firm && sub.customer) { const q = await D.collection('billing').where('stripeCustomer', '==', sub.customer).limit(1).get(); if (!q.empty) firm = q.docs[0].id; }
  if (!firm) return 'bez firmy';
  const BR = D.doc('billing/' + firm), b = (await BR.get()).data() || {};
  const it = (sub.items && sub.items.data && sub.items.data[0]) || {};
  const koniec = sub.current_period_end || it.current_period_end;
  const plan = (sub.metadata && sub.metadata.plan) || (it.price && it.price.metadata && it.price.metadata.plan) || b.plan;
  const iv = (sub.metadata && sub.metadata.interval) || (it.price && it.price.recurring && it.price.recurring.interval === 'year' ? 'rocne' : 'mesacne');
  const ch = { plan, interval: iv, stripeCustomer: sub.customer, stripeSub: sub.id, stripeStav: sub.status, cancelAtEnd: !!sub.cancel_at_period_end, manual: false, zmenene: new Date().toISOString() };
  if (['active', 'trialing'].includes(sub.status)) Object.assign(ch, { status: 'active', nextPayment: sub.cancel_at_period_end ? null : T(koniec), paidUntil: T(koniec), graceUntil: null });
  else if (['past_due', 'unpaid'].includes(sub.status)) Object.assign(ch, { status: 'past_due', graceUntil: b.status === 'past_due' && b.graceUntil ? b.graceUntil : admin.firestore.Timestamp.fromMillis(Date.now() + GRACE_DNI * 864e5) });
  else if (sub.status === 'canceled') Object.assign(ch, { status: 'canceled', paidUntil: T(sub.ended_at && koniec && koniec > sub.ended_at ? koniec : (koniec || sub.ended_at)), nextPayment: null, cancelAtEnd: false });
  else return 'stav ' + sub.status + ' – bez zmeny';
  try {
    const pm = sub.default_payment_method && typeof sub.default_payment_method === 'object' ? sub.default_payment_method : sub.default_payment_method ? await stripe('GET', 'payment_methods/' + sub.default_payment_method) : null;
    if (pm && pm.card) Object.assign(ch, { cardBrand: pm.card.brand, cardLast4: pm.card.last4 });
  } catch (_) {}
  await BR.set(ch, { merge: true });
  await D.collection('audit').add({ kedy: new Date().toISOString(), kto: 'stripe', firm, akcia: 'Stripe: ' + sub.status, detail: (plan || '') + ' ' + iv }).catch(() => {});
  return 'ok ' + firm + ' ' + ch.status;
}

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return json(res, 405, {});
    const raw = await rawBody(req);
    if (!overPodpis(raw, req.headers['stripe-signature'])) return json(res, 401, { chyba: 'Neplatný podpis' });
    const ev = JSON.parse(raw.toString('utf8')), o = ev.data && ev.data.object || {};
    let v = 'ignorované';
    if (ev.type === 'checkout.session.completed' && o.mode === 'subscription' && o.subscription) {
      const firm = o.client_reference_id || (o.metadata && o.metadata.firm);
      if (firm && o.customer) await db().doc('billing/' + firm).set({ stripeCustomer: o.customer }, { merge: true });
      v = await zapisSub(await stripe('GET', 'subscriptions/' + o.subscription + '?expand[]=default_payment_method'), firm);
    } else if (/^customer\.subscription\.(created|updated|deleted|resumed|paused)$/.test(ev.type)) {
      v = await zapisSub(o);
    } else if ((ev.type === 'invoice.paid' || ev.type === 'invoice.payment_failed') && (o.subscription || (o.parent && o.parent.subscription_details && o.parent.subscription_details.subscription))) {
      const sid = o.subscription || o.parent.subscription_details.subscription;
      v = await zapisSub(await stripe('GET', 'subscriptions/' + sid + '?expand[]=default_payment_method'));
    }
    return json(res, 200, { ok: true, v });
  } catch (e) { return json(res, 500, { chyba: e.message }); }
};
module.exports.config = { api: { bodyParser: false } };
