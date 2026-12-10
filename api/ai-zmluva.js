/* Nahratá zmluva → AI vyčíta strany, dátumy a výpovednú lehotu. Len pre balíky s AI (Professional a vyššie). */
const { db, whoIs, maAI, json } = require('./_lib');
const MODEL = process.env.SUBBY_AI_MODEL || 'claude-haiku-5-5';
const LIMIT_MES = 100; // čítanie zmlúv – samostatný limit, neuberá z otázok asistenta

const NASTROJ = { name: 'zmluva', description: 'Údaje vyčítané zo zmluvy.', input_schema: { type: 'object', properties: {
  nazov: { type: 'string', description: 'Krátky názov zmluvy, napr. „Werkvertrag – Neubau Halle Berlin“' },
  typ: { type: 'string', enum: ['Werkvertrag s klientom', 'Zmluva s pracovníkom', 'Subdodávateľská zmluva', 'Nájom ubytovania', 'Leasing / auto', 'Iná'] },
  strana: { type: 'string', description: 'Druhá zmluvná strana (firma alebo osoba) – nie firma, ktorá zmluvu nahrala' },
  od: { type: 'string', description: 'Začiatok platnosti YYYY-MM-DD' },
  do: { type: 'string', description: 'Koniec platnosti YYYY-MM-DD; prázdne ak je na neurčito' },
  podpis: { type: 'string', description: 'Dátum podpisu YYYY-MM-DD' },
  vypoved: { type: 'string', description: 'Výpovedná lehota / automatické predĺženie, krátko po slovensky' },
  suma: { type: 'string', description: 'Cena, sadzba alebo nájom, napr. „38 €/h“' },
  poznamka: { type: 'string', description: 'Čo je dôležité ustriehnuť (zádržné, pokuty, poistenie) – max 2 vety po slovensky' } },
  required: ['typ'] } };

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return json(res, 405, {});
    const ja = await whoIs(req);
    if (!['owner', 'admin'].includes(ja.role)) return json(res, 403, { chyba: 'Len pre vedenie firmy' });
    if (!(await maAI(ja.firm))) return json(res, 402, { chyba: 'Automatické čítanie zmlúv je v balíku Professional a vyššom.' });
    if (!process.env.ANTHROPIC_API_KEY) return json(res, 503, { chyba: 'AI zatiaľ nie je zapojená.' });
    const body = typeof req.body === 'object' && req.body ? req.body : JSON.parse(req.body || '{}');
    const F = db().doc('firms/' + ja.firm);
    const s = (await F.collection('subory').doc(String(body.subor || '')).get()).data();
    if (!s || !s.data) return json(res, 404, { chyba: 'Súbor sa nenašiel.' });
    const mes = new Date().toISOString().slice(0, 7), st = ((await F.get()).data() || {}).aiZmluvy || {};
    const pocet = st.mes === mes ? (st.pocet || 0) : 0;
    if (pocet >= LIMIT_MES) return json(res, 429, { chyba: 'Mesačný limit čítania zmlúv (100) je vyčerpaný.' });
    await F.set({ aiZmluvy: { mes, pocet: pocet + 1 } }, { merge: true });
    const m = String(s.data).match(/^data:([^;]+);base64,(.*)$/); if (!m) return json(res, 400, { chyba: 'Neznámy formát súboru.' });
    const mt = m[1], b64 = m[2];
    const blok = mt === 'application/pdf' ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b64 } }
      : /^image\/(jpeg|png|webp|gif)$/.test(mt) ? { type: 'image', source: { type: 'base64', media_type: mt, data: b64 } } : null;
    if (!blok) return json(res, 400, { chyba: 'Nahrajte PDF alebo fotku zmluvy.' });
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, max_tokens: 800, tools: [NASTROJ], tool_choice: { type: 'tool', name: 'zmluva' },
        messages: [{ role: 'user', content: [blok, { type: 'text', text: 'Toto je zmluva firmy „' + ((await F.get()).data() || {}).nazov + '“. Vyčítaj z nej údaje nástrojom „zmluva“. Vyplň len to, čo v zmluve naozaj je – nič si nevymýšľaj. Dátumy vo formáte YYYY-MM-DD.' }] }] }) });
    const j = await r.json(); if (!r.ok) throw new Error('AI: ' + (j.error && j.error.message || r.status));
    const t = (j.content || []).find(c => c.type === 'tool_use');
    return json(res, 200, { zmluva: t ? t.input : {} });
  } catch (e) { return json(res, e.code || 500, { chyba: e.message }); }
};
module.exports.config = { maxDuration: 60 };
