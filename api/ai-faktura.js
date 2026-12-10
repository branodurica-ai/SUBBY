/* Nahratá faktúra (PDF/fotka) → AI vyčíta údaje do formulára. Len pre balíky s AI (Professional a vyššie). */
const { db, whoIs, maAI, json } = require('./_lib');
const MODEL = process.env.SUBBY_AI_MODEL || 'claude-haiku-5-5';
const LIMIT_MES = 300;
const NASTROJ = { name: 'faktura', description: 'Údaje vyčítané z faktúry.', input_schema: { type: 'object', properties: {
  smer: { type: 'string', enum: ['vydana', 'prijata'], description: 'vydana = faktúru vystavila naša firma; prijata = faktúru vystavil niekto našej firme' },
  cislo: { type: 'string' }, dodavatel: { type: 'string' }, odberatel: { type: 'string' },
  dodavatelAdresa: { type: 'string', description: 'Adresa dodávateľa v jednom riadku' }, dodavatelIco: { type: 'string', description: 'IČO / Handelsregister dodávateľa' }, dodavatelDic: { type: 'string', description: 'DIČ / IČ DPH / USt-IdNr. dodávateľa' }, dodavatelEmail: { type: 'string' },
  odberatelAdresa: { type: 'string', description: 'Adresa odberateľa v jednom riadku' }, odberatelIco: { type: 'string', description: 'IČO / Handelsregister odberateľa' }, odberatelDic: { type: 'string', description: 'DIČ / IČ DPH / USt-IdNr. odberateľa' }, odberatelEmail: { type: 'string' },
  datum: { type: 'string', description: 'Dátum vystavenia YYYY-MM-DD' }, splatnost: { type: 'string', description: 'YYYY-MM-DD' },
  sumaBezDph: { type: 'number', description: 'Základ dane / suma bez DPH' }, sumaSpolu: { type: 'number', description: 'Suma na úhradu' },
  mena: { type: 'string' }, vs: { type: 'string' }, miesto: { type: 'string', description: 'Stavba / miesto plnenia / adresa stavby, ak je uvedená' },
  obdobieOd: { type: 'string', description: 'Obdobie plnenia od YYYY-MM-DD' }, obdobieDo: { type: 'string', description: 'Obdobie plnenia do YYYY-MM-DD' }, predmet: { type: 'string', description: 'Predmet krátko po slovensky' },
  hodiny: { type: 'number', description: 'Počet fakturovaných hodín, ak je uvedený' } } } };
module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return json(res, 405, {});
    const ja = await whoIs(req);
    if (!['owner', 'admin'].includes(ja.role)) return json(res, 403, { chyba: 'Len pre vedenie firmy' });
    if (!(await maAI(ja.firm))) return json(res, 402, { chyba: 'Automatické čítanie faktúr je v balíku Professional a vyššom.' });
    if (!process.env.ANTHROPIC_API_KEY) return json(res, 503, { chyba: 'AI zatiaľ nie je zapojená.' });
    const body = typeof req.body === 'object' && req.body ? req.body : JSON.parse(req.body || '{}');
    const F = db().doc('firms/' + ja.firm), fd = (await F.get()).data() || {};
    const s = (await F.collection('subory').doc(String(body.subor || '')).get()).data();
    if (!s || !s.data) return json(res, 404, { chyba: 'Súbor sa nenašiel.' });
    const mes = new Date().toISOString().slice(0, 7), st = fd.aiFaktury || {}, pocet = st.mes === mes ? (st.pocet || 0) : 0;
    if (pocet >= LIMIT_MES) return json(res, 429, { chyba: 'Mesačný limit čítania faktúr je vyčerpaný.' });
    await F.set({ aiFaktury: { mes, pocet: pocet + 1 } }, { merge: true });
    const m = String(s.data).match(/^data:([^;]+);base64,(.*)$/); if (!m) return json(res, 400, { chyba: 'Neznámy formát súboru.' });
    const blok = m[1] === 'application/pdf' ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: m[2] } }
      : /^image\/(jpeg|png|webp|gif)$/.test(m[1]) ? { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } } : null;
    if (!blok) return json(res, 400, { chyba: 'Nahrajte PDF alebo fotku faktúry.' });
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST',
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, max_tokens: 700, tools: [NASTROJ], tool_choice: { type: 'tool', name: 'faktura' },
        messages: [{ role: 'user', content: [blok, { type: 'text', text: 'Naša firma je „' + (fd.nazov || '') + '“. Vyčítaj z tejto faktúry údaje nástrojom „faktura“. Vyplň len to, čo na faktúre naozaj je. Dátumy YYYY-MM-DD.' }] }] }) });
    const j = await r.json(); if (!r.ok) throw new Error('AI: ' + (j.error && j.error.message || r.status));
    const t = (j.content || []).find(c => c.type === 'tool_use');
    return json(res, 200, { faktura: t ? t.input : {} });
  } catch (e) { return json(res, e.code || 500, { chyba: e.message }); }
};
module.exports.config = { maxDuration: 60 };
