/* Stripe cez REST (bez SDK). Kľúče sú iba vo Verceli: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET. */
const crypto = require('crypto');

function form(o, pre, out) {
  out = out || [];
  for (const [k, v] of Object.entries(o || {})) {
    if (v === undefined || v === null) continue;
    const key = pre ? pre + '[' + k + ']' : k;
    if (Array.isArray(v)) v.forEach((x, i) => (typeof x === 'object' ? form(x, key + '[' + i + ']', out) : out.push(encodeURIComponent(key + '[' + i + ']') + '=' + encodeURIComponent(x))));
    else if (typeof v === 'object') form(v, key, out);
    else out.push(encodeURIComponent(key) + '=' + encodeURIComponent(v));
  }
  return out;
}

async function stripe(method, path, body) {
  if (!process.env.STRIPE_SECRET_KEY) throw Object.assign(new Error('Platby zatiaľ nie sú zapojené.'), { code: 503 });
  const r = await fetch('https://api.stripe.com/v1/' + path, {
    method,
    headers: { authorization: 'Bearer ' + process.env.STRIPE_SECRET_KEY, 'content-type': 'application/x-www-form-urlencoded', 'Stripe-Version': '2024-06-20' },
    body: body ? form(body).join('&') : undefined
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error('Stripe: ' + ((j.error && j.error.message) || r.status)), { code: 502 });
  return j;
}

/* Overenie podpisu webhooku (hlavička Stripe-Signature: t=…,v1=…). */
function overPodpis(raw, hlavicka) {
  const sec = process.env.STRIPE_WEBHOOK_SECRET || '';
  if (!sec) return false;
  const p = {}; String(hlavicka || '').split(',').forEach(x => { const i = x.indexOf('='); if (i > 0) (p[x.slice(0, i)] = p[x.slice(0, i)] || []).push(x.slice(i + 1)); });
  const t = (p.t || [])[0];
  if (!t || Math.abs(Date.now() / 1000 - Number(t)) > 600) return false;
  const exp = crypto.createHmac('sha256', sec).update(t + '.' + raw.toString('utf8')).digest('hex');
  return (p.v1 || []).some(v => v.length === exp.length && crypto.timingSafeEqual(Buffer.from(v), Buffer.from(exp)));
}

module.exports = { stripe, overPodpis };
