/* Prichádzajúce e-maily → AI → dopyt alebo uchádzač v SUBBY.
   Volá ho Cloudflare Email Worker (navod/cloudflare-worker.js) s celým mailom v tele. */
const crypto = require('crypto');
const { db, maAI, json, rawBody, DOMENA } = require('./_lib');

const MODEL = process.env.SUBBY_AI_MODEL || 'claude-haiku-5-5';
const LIMIT_DEN = 200;
const dnes = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Bratislava' });

const NASTROJ = {
  name: 'zapis',
  description: 'Zapíše výsledok prečítania e-mailu do SUBBY.',
  input_schema: {
    type: 'object',
    properties: {
      typ: { type: 'string', enum: ['dopyt', 'uchadzac', 'faktura', 'ine'], description: 'dopyt = klient/objednávateľ hľadá ľudí alebo partiu na prácu; uchadzac = človek sa hlási do práce alebo posiela životopis; faktura = v e-maile alebo prílohe je faktúra (Rechnung, invoice); ine = všetko ostatné (reklama, newsletter…)' },
      dovod: { type: 'string', description: 'Jedna krátka veta po slovensky, prečo tento typ.' },
      dopyt: { type: 'object', properties: {
        miesto: { type: 'string', description: 'Mesto/miesto stavby' },
        klient: { type: 'string', description: 'Firma, ktorá dopyt posiela' },
        nastup: { type: 'string', description: 'Dátum nástupu YYYY-MM-DD, ak je známy' },
        ludia: { type: 'integer', description: 'Počet ľudí' },
        druh: { type: 'string', description: 'Druh práce / profesia, krátko' },
        sadzba: { type: 'number', description: 'Ponúkaná hodinová sadzba v € (len číslo)' },
        trvanie: { type: 'string' },
        poziadavky: { type: 'string', description: 'Jazyk, certifikáty, auto, náradie…' },
        poznamka: { type: 'string', description: 'Krátke zhrnutie dopytu po slovensky' },
        kontakt: { type: 'string', description: 'Kontaktná osoba a telefón' } } },
      faktura: { type: 'object', properties: {
        smer: { type: 'string', enum: ['vydana', 'prijata'], description: 'vydana = faktúru vystavila naša firma (dodávateľ je naša firma); prijata = faktúru niekto vystavil našej firme' },
        cislo: { type: 'string', description: 'Číslo faktúry' }, dodavatel: { type: 'string' }, odberatel: { type: 'string' },
        datum: { type: 'string', description: 'Dátum vystavenia YYYY-MM-DD' }, splatnost: { type: 'string', description: 'Dátum splatnosti YYYY-MM-DD' },
        obdobieOd: { type: 'string', description: 'Obdobie plnenia od YYYY-MM-DD' }, obdobieDo: { type: 'string', description: 'Obdobie plnenia do YYYY-MM-DD' },
        suma: { type: 'number', description: 'Suma na úhradu (celková, vrátane DPH ak je)' }, mena: { type: 'string', description: 'EUR, CZK…' },
        vs: { type: 'string', description: 'Variabilný symbol / Verwendungszweck' }, miesto: { type: 'string', description: 'Stavba alebo miesto plnenia, ak je uvedené' },
        partnerAdresa: { type: 'string', description: 'Adresa druhej strany (odberateľa pri vydanej, dodávateľa pri prijatej) v jednom riadku' }, partnerIco: { type: 'string', description: 'IČO / Handelsregister druhej strany' }, partnerDic: { type: 'string', description: 'DIČ / IČ DPH / USt-IdNr. druhej strany' }, partnerEmail: { type: 'string' },
        predmet: { type: 'string', description: 'Predmet faktúry krátko' } } },
      uchadzac: { type: 'object', properties: {
        meno: { type: 'string' }, kontakt: { type: 'string', description: 'Telefón a/alebo e-mail' },
        profesia: { type: 'string' },
        nemcina: { type: 'string', enum: ['neuvedené', 'nie', 'základy', 'dorozumie sa', 'plynule'] },
        bydlisko: { type: 'string' }, auto: { type: 'string', enum: ['neuvedené', 'áno', 'nie'] },
        nastup: { type: 'string', description: 'Kedy môže nastúpiť' },
        skusenosti: { type: 'string', description: 'Kde a koľko rokov pracoval, čo vie – stručne' },
        zhrnutie: { type: 'string', description: '2–3 vety po slovensky pre zamestnávateľa' } } }
    },
    required: ['typ', 'dovod']
  }
};

async function precitajAI(m, prilohy, firma, smer) {
  const text = [`Od: ${m.from && m.from.text || ''}`, `Predmet: ${m.subject || ''}`, `Dátum: ${m.date ? m.date.toISOString().slice(0, 10) : dnes()}`, '', String(m.text || '').slice(0, 30000)].join('\n');
  const content = [{ type: 'text', text: 'Prečítaj tento e-mail, ktorý prišiel stavebnej / montážnej firme „' + (firma || '') + '“ (naša firma), a zapíš ho nástrojom „zapis“. Ak je v ňom faktúra, urč, či ju vystavila naša firma (vydana) alebo niekto nám (prijata).' + (smer === 'odoslane' ? ' Tento e-mail naša firma ODOSLALA (je z priečinka Odoslané) – faktúra v ňom je teda vydaná, ak ju nevystavil niekto iný. Dopyty a uchádzačov v odoslaných mailoch nezapisuj (typ ine).' : '') + ' Vypĺňaj len to, čo v e-maile naozaj je – nič si nevymýšľaj. Texty píš po slovensky.\n\n' + text }];
  for (const p of prilohy) content.push(p);
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL, max_tokens: 1500, tools: [NASTROJ], tool_choice: { type: 'tool', name: 'zapis' }, messages: [{ role: 'user', content }] })
  });
  const j = await r.json();
  if (!r.ok) throw new Error('AI: ' + (j.error && j.error.message || r.status));
  const t = (j.content || []).find(c => c.type === 'tool_use');
  return { vysl: t ? t.input : { typ: 'ine', dovod: 'AI nevrátila výsledok' }, tokeny: j.usage || {} };
}

async function prilohyPreAI(att) {
  const out = [], subory = [];
  for (const a of (att || []).slice(0, 6)) {
    const ct = String(a.contentType || '').toLowerCase(), n = String(a.filename || 'priloha');
    if (!a.content || a.content.length > 4.5e6) continue;
    if (ct === 'application/pdf' || /\.pdf$/i.test(n)) { out.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: a.content.toString('base64') } }); subory.push(a); }
    else if (/^image\/(jpeg|png|webp|gif)$/.test(ct) && a.content.length > 20000) { out.push({ type: 'image', source: { type: 'base64', media_type: ct, data: a.content.toString('base64') } }); subory.push(a); }
    else if (/wordprocessingml|msword/.test(ct) || /\.docx$/i.test(n)) {
      try { const t = (await require('mammoth').extractRawText({ buffer: a.content })).value; out.push({ type: 'text', text: 'Príloha ' + n + ':\n' + String(t).slice(0, 20000) }); subory.push(a); } catch (_) {}
    }
    if (out.length >= 3) break;
  }
  return { out, subory };
}

const povolene = (povoleni, from) => {
  if (!povoleni || !povoleni.length) return true;
  const f = String(from || '').toLowerCase(), dom = '@' + f.split('@')[1];
  return povoleni.some(p => p === f || p === dom || (p.startsWith('@') && f.endsWith(p)) || (!p.includes('@') && f.endsWith('@' + p)));
};

/* Overenie podpisu webhooku z Resend (Svix): v1 = HMAC-SHA256(base64(secret), "id.timestamp.body"). */
function svixOk(req, body) {
  const sec = process.env.RESEND_WEBHOOK_SECRET; if (!sec) return false;
  const id = req.headers['svix-id'], ts = req.headers['svix-timestamp'], sig = String(req.headers['svix-signature'] || '');
  if (!id || !ts || Math.abs(Date.now() / 1000 - Number(ts)) > 600) return false;
  const key = Buffer.from(sec.replace(/^whsec_/, ''), 'base64');
  const exp = crypto.createHmac('sha256', key).update(id + '.' + ts + '.' + body.toString('utf8')).digest('base64');
  return sig.split(' ').some(s => { const v = s.split(',')[1] || ''; return v.length === exp.length && crypto.timingSafeEqual(Buffer.from(v), Buffer.from(exp)); });
}
const najdiAdresu = list => (list || []).map(x => String(x || '').toLowerCase().replace(/^.*<|>.*$/g, '').trim()).find(x => x.endsWith('@' + DOMENA)) || '';

/* Spoločné spracovanie jedného mailu (z Resend, Cloudflare aj z pripojenej schránky). */
async function spracuj({ firm, F, fd, buf, fromHint = '', zdroj = 'e-mail', smer = '', bezFiltra = false }) {
    const m = await require('mailparser').simpleParser(buf);
    const from = String((m.from && m.from.value && m.from.value[0] && m.from.value[0].address) || fromHint || '').toLowerCase();
    const id = crypto.createHash('sha1').update(String(m.messageId || '') + '|' + from + '|' + (m.subject || '') + '|' + (m.date ? m.date.toISOString() : buf.length)).digest('hex').slice(0, 24);
    const L = F.collection('mail_log').doc(id);
    if ((await L.get()).exists) return ({ ok: true, duplicita: true });
    const log = { od: from, predmet: String(m.subject || '').slice(0, 200), kedy: new Date().toISOString() };

    // Potvrdenie preposielania z Gmailu – kód ukážeme firme v appke.
    if (/forwarding-noreply@google\.com/.test(from) || /forwarding confirmation|potvrdenie preposielania|potvrzení přeposílání/i.test(m.subject || '')) {
      const kod = (String(m.text || '').match(/\b\d{8,10}\b/) || [''])[0], link = (String(m.text || '').match(/https:\/\/mail[^\s>]*google\.com\/mail\/[^\s>]+/) || [''])[0];
      await L.set(Object.assign(log, { vysledok: 'potvrdenie', kod, link }));
      return ({ ok: true, potvrdenie: true });
    }
    if (!bezFiltra && !povolene((fd.mail || {}).povoleni, from)) { await L.set(Object.assign(log, { vysledok: 'nepovolený odosielateľ' })); return ({ ok: true }); }

    const den = dnes(), st = fd.mailStat || {};
    const pocet = st.den === den ? (st.pocet || 0) : 0;
    if (pocet >= LIMIT_DEN) { await L.set(Object.assign(log, { vysledok: 'denný limit' })); return ({ ok: true }); }
    if (!(await maAI(firm))) { await L.set(Object.assign(log, { vysledok: 'balík bez AI' })); return ({ ok: true }); }
    if (!process.env.ANTHROPIC_API_KEY) { await L.set(Object.assign(log, { vysledok: 'AI nie je zapojená' })); return ({ ok: true }); }
    await F.set({ mailStat: { den, pocet: pocet + 1 } }, { merge: true });

    const { out, subory } = await prilohyPreAI(m.attachments);
    const { vysl, tokeny } = await precitajAI(m, out, fd.nazov, smer);
    log.vysledok = vysl.typ; log.dovod = vysl.dovod || ''; log.tokeny = { in: tokeny.input_tokens || 0, out: tokeny.output_tokens || 0 };
    const clean = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== undefined && v !== null && v !== ''));

    if (vysl.typ === 'dopyt') {
      const d = clean(vysl.dopyt);
      const doc = Object.assign({ miesto: d.miesto || d.klient || (m.subject || 'Dopyt z e-mailu') }, d, { od: d.klient || from, email: from, prijate: den, stav: 'Nové', zdroj, predmet: log.predmet, mailId: id });
      if (doc.ludia !== undefined) doc.ludia = String(doc.ludia);
      const ref = F.collection('dopyty').doc('m-' + id); await ref.set(doc); log.zaznam = 'dopyty/m-' + id;
    } else if (vysl.typ === 'faktura') {
      const fa = clean(vysl.faktura), typ = fa.smer === 'prijata' ? 'prijatá' : 'vydaná';
      const partner = String((typ === 'vydaná' ? fa.odberatel : fa.dodavatel) || from).trim();
      const cislo = String(fa.cislo || '').trim();
      const dup = cislo ? (await F.collection('faktury').where('cislo', '==', cislo).get()).docs.some(x => (x.data().typ || '') === typ) : false;
      if (dup) { log.vysledok = 'faktúra už je v SUBBY'; }
      else {
        const S = (await F.collection('stavby').get()).docs.map(x => Object.assign({ id: x.id }, x.data()));
        const nz = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        const kand = S.filter(s => s.klient && (nz(partner).includes(nz(s.klient).slice(0, 8)) || nz(s.klient).includes(nz(partner).slice(0, 8))));
        const ma = s => { const t = nz(fa.miesto); if (!t) return false; const w = (nz(s.nazov) + ' ' + nz(s.adresa)).split(/[^a-z0-9]+/).filter(x => x.length >= 4 && !/^(strasse|stra|gmbh|halle|stavba)$/.test(x)); return w.some(x => t.includes(x)); };
        const mm = kand.filter(ma);
        const st = mm.length === 1 ? mm[0] : (kand.length === 1 ? kand[0] : null);
        const doc = { typ, cislo: cislo || ('bez čísla ' + den), partner, datum: fa.datum || den, splatnost: fa.splatnost || '', suma: +fa.suma || 0, hodiny: null, uhradene: false,
          stavba: st ? st.id : '', stavbaVybrat: !st && kand.length > 1 ? kand.map(x => x.id) : null, poznamka: [fa.predmet, fa.mena && fa.mena !== 'EUR' ? fa.mena : '', fa.vs ? 'VS ' + fa.vs : ''].filter(Boolean).join(' · '),
          vs: fa.vs || '', protistrana: { adresa: fa.partnerAdresa || '', ico: fa.partnerIco || '', dic: fa.partnerDic || '', email: fa.partnerEmail || '' }, obdobieOd: fa.obdobieOd || '', obdobieDo: fa.obdobieDo || '', pridane: new Date().toISOString().slice(0, 16), zdroj, mailId: id };
        await F.collection('faktury').doc('m-' + id).set(doc); log.zaznam = 'faktury/m-' + id; log.vysledok = typ === 'vydaná' ? 'faktura_vydana' : 'faktura_prijata';
      }
    } else if (vysl.typ === 'uchadzac') {
      const u = clean(vysl.uchadzac);
      const doc = Object.assign({ meno: u.meno || (m.from && m.from.value && m.from.value[0] && m.from.value[0].name) || from }, u, { kontakt: u.kontakt || from, stav: 'Nový', prijate: den, zdroj, predmet: log.predmet, mailId: id });
      const cv = subory.find(a => a.content.length <= 700 * 1024);
      if (cv) {
        const sid = 'm-' + id;
        await F.collection('subory').doc(sid).set({ nazov: cv.filename || 'zivotopis', typ: cv.contentType, velkost: cv.content.length, data: 'data:' + cv.contentType + ';base64,' + cv.content.toString('base64'), od: 'e-mail', kedy: log.kedy });
        doc.zivotopis = { id: sid, nazov: cv.filename || 'Životopis' };
      }
      const ref = F.collection('uchadzaci').doc('m-' + id); await ref.set(doc); log.zaznam = 'uchadzaci/m-' + id;
    }
    await L.set(log);
    return ({ ok: true, typ: vysl.typ });
}

module.exports = async (req, res) => {
  try {
    if (req.method !== 'POST') return json(res, 405, {});
    const body = await rawBody(req);
    let to = '', buf;
    if (req.headers['svix-id']) {
      // Resend: webhook nesie len id mailu; celý mail si stiahneme cez API.
      if (!svixOk(req, body)) return json(res, 401, { chyba: 'podpis' });
      const ev = JSON.parse(body.toString('utf8') || '{}');
      if (ev.type !== 'email.received') return json(res, 200, { ok: true, ignorovane: ev.type });
      const r = await fetch('https://api.resend.com/emails/receiving/' + encodeURIComponent(ev.data.email_id), { headers: { authorization: 'Bearer ' + process.env.RESEND_API_KEY } });
      const em = await r.json(); if (!r.ok) throw new Error('Resend: ' + (em.message || r.status));
      to = najdiAdresu([].concat(em.to || [], em.received_for || [], em.cc || [], ev.data.to || []));
      if (!em.raw || !em.raw.download_url) throw new Error('Resend: chýba raw');
      const rr = await fetch(em.raw.download_url); if (!rr.ok) throw new Error('Resend raw: ' + rr.status);
      buf = Buffer.from(await rr.arrayBuffer());
    } else {
      // Cloudflare Email Worker (záložná cesta).
      if (!process.env.SUBBY_INBOUND_KEY || req.headers['x-subby-key'] !== process.env.SUBBY_INBOUND_KEY) return json(res, 401, {});
      to = String(req.headers['x-to'] || '').toLowerCase().trim(); buf = body;
    }
    const alias = to.split('@')[0].split('+')[0];
    if (!alias || !to.endsWith('@' + DOMENA)) return json(res, 200, { ok: false, dovod: 'zlá adresa' });
    const am = (await db().doc('mail_alias/' + alias).get()).data();
    if (!am) return json(res, 200, { ok: false, dovod: 'neznáma adresa' });
    const firm = am.firm, F = db().doc('firms/' + firm), fd = (await F.get()).data() || {};
    return json(res, 200, await spracuj({ firm, F, fd, buf, fromHint: req.headers['x-from'] || '' }));
  } catch (e) {
    console.error(e);
    return json(res, 500, { chyba: e.message });
  }
};
module.exports.config = { maxDuration: 60 };
module.exports.spracuj = spracuj;
