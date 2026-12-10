/* Kontrola, či je AI zapojená (len pre vedenie firmy). Nevracia kľúč, len ok/chyba. */
const { whoIs, json } = require('./_lib');
module.exports = async (req, res) => {
  try {
    const ja = await whoIs(req);
    if (!['owner', 'admin'].includes(ja.role)) return json(res, 403, { chyba: 'Len pre vedenie firmy' });
    if (!process.env.ANTHROPIC_API_KEY) return json(res, 200, { ok: false, chyba: 'kľúč chýba' });
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: process.env.SUBBY_AI_MODEL || 'claude-haiku-5-5', max_tokens: 10, messages: [{ role: 'user', content: 'Odpovedz jedným slovom: ahoj' }] }) });
    const j = await r.json().catch(() => ({}));
    return json(res, 200, r.ok ? { ok: true, odpoved: ((j.content || [])[0] || {}).text || '' } : { ok: false, status: r.status, chyba: (j.error && j.error.message) || '' });
  } catch (e) { return json(res, 500, { ok: false, chyba: String(e.message || e) }); }
};
