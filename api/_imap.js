/* Pripojená e-mailová schránka (IMAP): šifrované heslo, nájdenie servera, čítanie nových mailov. */
const crypto = require('crypto');
const dns = require('dns').promises;
const { db } = require('./_lib');

function kluc() {
  const raw = String(process.env.FIREBASE_SERVICE_ACCOUNT || '{}').trim();
  let sa; try { sa = JSON.parse(raw); } catch (e) { const m = /position (\d+)/.exec(e.message); if (!m) throw e; sa = JSON.parse(raw.slice(0, +m[1])); }
  if (!sa.private_key) throw new Error('Chýba FIREBASE_SERVICE_ACCOUNT');
  return crypto.createHash('sha256').update(sa.private_key + '|subby-imap-v1').digest();
}
const zasifruj = txt => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', kluc(), iv);
  const data = Buffer.concat([c.update(String(txt), 'utf8'), c.final()]); return { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') }; };
const odsifruj = o => { const d = crypto.createDecipheriv('aes-256-gcm', kluc(), Buffer.from(o.iv, 'base64')); d.setAuthTag(Buffer.from(o.tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(o.data, 'base64')), d.final()]).toString('utf8'); };

async function ispdb(domain) {
  try { const r = await fetch('https://autoconfig.thunderbird.net/v1.1/' + encodeURIComponent(domain), { signal: AbortSignal.timeout(5000) }); if (!r.ok) return null;
    const x = await r.text(), m = x.match(/<incomingServer type="imap">[\s\S]*?<hostname>([^<]+)<\/hostname>[\s\S]*?<port>(\d+)<\/port>[\s\S]*?<socketType>([^<]+)<\/socketType>/);
    return m ? { host: m[1].replace('%EMAILDOMAIN%', domain), port: +m[2], secure: /SSL/i.test(m[3]) } : null; } catch (_) { return null; }
}
/* Kandidáti na IMAP server pre danú adresu. */
async function kandidati(email, host) {
  if (host) return [{ host, port: 993, secure: true }];
  const domain = String(email).split('@')[1].toLowerCase(), out = [];
  if (/^(gmail|googlemail)\.com$/.test(domain)) return [{ host: 'imap.gmail.com', port: 993, secure: true }];
  let mx = [];
  try { mx = (await dns.resolveMx(domain)).sort((a, b) => a.priority - b.priority).map(x => x.exchange.toLowerCase()); } catch (_) {}
  if (mx.some(h => /protection\.outlook\.com$/.test(h))) throw Object.assign(new Error('Microsoft 365 / Outlook nepovoľuje pripojenie heslom. Použite preposielanie mailov na adresu SUBBY.'), { code: 400 });
  if (mx.some(h => /google(mail)?\.com$/.test(h))) return [{ host: 'imap.gmail.com', port: 993, secure: true }];
  const a = await ispdb(domain); if (a) out.push(a);
  const mxd = mx[0] ? mx[0].split('.').slice(-2).join('.') : '';
  if (mxd && mxd !== domain) { const b = await ispdb(mxd); if (b) out.push(b); }
  out.push({ host: 'imap.' + domain, port: 993, secure: true }, { host: 'mail.' + domain, port: 993, secure: true });
  if (mxd && mxd !== domain) out.push({ host: 'imap.' + mxd, port: 993, secure: true });
  if (mx[0]) out.push({ host: mx[0], port: 993, secure: true });
  const seen = new Set(); return out.filter(x => !seen.has(x.host) && seen.add(x.host));
}
function klient(c, user, pass) {
  const { ImapFlow } = require('imapflow');
  return new ImapFlow({ host: c.host, port: c.port, secure: c.secure !== false, auth: { user, pass }, logger: false, socketTimeout: 20000, greetingTimeout: 8000, connectionTimeout: 8000 });
}
/* Overí prihlásenie, nájde priečinok Odoslané. */
async function over(email, pass, host) {
  let posl = null;
  for (const c of await kandidati(email, host)) {
    const k = klient(c, email, pass);
    try { await k.connect(); const L = await k.list(); const sent = (L.find(x => x.specialUse === '\\Sent') || L.find(x => /^(sent|odoslan|odeslan|gesendet|sent items|sent messages)/i.test(x.name)) || {}).path || '';
      await k.logout(); return { host: c.host, port: c.port, secure: c.secure !== false, sent }; }
    catch (e) { posl = e; try { k.close(); } catch (_) {} if (e && (e.authenticationFailed || /auth|login|credentials|password/i.test(e.responseText || e.message || ''))) throw Object.assign(new Error('Nesprávny e-mail alebo heslo' + (/gmail/.test(c.host) ? ' (pri Gmaile použite heslo pre aplikáciu)' : '') + '.'), { code: 400 }); }
  }
  throw Object.assign(new Error('Nepodarilo sa nájsť e-mailový server. Zadajte adresu servera (IMAP) ručne.' + (posl ? ' (' + (posl.code || posl.message) + ')' : '')), { code: 400 });
}

const KLUC_SLOVA = /(anfrage|angebot|dopyt|popt[aá]vk|ponuk|bewerbung|[žz]ivotopis|lebenslauf|\bcv\b|rechnung|fakt[uú]r|invoice|elektrik|elektriker|monteur|monter|partie|arbeiter|personal|pracovn[ií]k|zamestnan|job|pr[aá]c[ua])/i;
function prilohy(bs, out = []) { if (!bs) return out; const fn = String((bs.dispositionParameters && bs.dispositionParameters.filename) || (bs.parameters && bs.parameters.name) || '');
  const t = String(bs.type || '').toLowerCase(); if (fn || /pdf|msword|wordprocessing/.test(t)) out.push({ t, fn }); (bs.childNodes || []).forEach(c => prilohy(c, out)); return out; }

/* Prečíta nové maily jednej firmy. Vráti počet spracovaných. */
async function synchronizuj(firm, { limit = 12, casDo = Date.now() + 40000 } = {}) {
  const { spracuj } = require('./inbound');
  const R = db().doc('imap/' + firm), cfg = (await R.get()).data(); if (!cfg) return { spracovane: 0 };
  const F = db().doc('firms/' + firm), fd = (await F.get()).data() || {};
  const k = klient(cfg, cfg.user, odsifruj(cfg.enc)); let n = 0, chyba = '';
  const stav = Object.assign({}, cfg.stav);
  try {
    await k.connect();
    for (const [kluc, path, smer] of [['INBOX', 'INBOX', 'dorucene'], ['SENT', cfg.sent, 'odoslane']]) {
      if (!path || n >= limit || Date.now() > casDo) continue;
      const lock = await k.getMailboxLock(path);
      try {
        const mb = k.mailbox, s = stav[kluc] || {};
        let od = s.uid;
        if (!od || s.v !== String(mb.uidValidity)) {
          if (smer === 'odoslane') { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); const u = await k.search({ since: d }, { uid: true }); od = u && u.length ? Math.min(...u) : mb.uidNext; }
          else od = mb.uidNext;
          stav[kluc] = { v: String(mb.uidValidity), uid: od };
        }
        if (od >= mb.uidNext) continue;
        const kand = [];
        for await (const msg of k.fetch(od + ':*', { uid: true, envelope: true, bodyStructure: true }, { uid: true })) {
          if (msg.uid < od) continue;
          const pr = prilohy(msg.bodyStructure), pdf = pr.some(p => /pdf/.test(p.t) || /\.pdf$/i.test(p.fn)), subj = String(msg.envelope && msg.envelope.subject || '');
          const odk = String(((msg.envelope && msg.envelope.from) || [])[0] && msg.envelope.from[0].address || '').toLowerCase();
          const chce = smer === 'odoslane' ? pdf : (!/no-?reply|newsletter|mailer-daemon|notification/.test(odk) && (pr.length > 0 || KLUC_SLOVA.test(subj)));
          kand.push({ uid: msg.uid, chce });
        }
        for (const c of kand) {
          if (n >= limit || Date.now() > casDo) break;
          if (c.chce) { const one = await k.fetchOne(String(c.uid), { source: true }, { uid: true });
            if (one && one.source && one.source.length < 4.5e6) { await spracuj({ firm, F, fd, buf: one.source, zdroj: 'e-mail', smer, bezFiltra: true }); n++; } }
          stav[kluc] = { v: String(mb.uidValidity), uid: c.uid + 1 };
        }
      } finally { lock.release(); }
    }
    await k.logout();
  } catch (e) { chyba = e.authenticationFailed ? 'Heslo k schránke prestalo platiť – pripojte ju znova.' : String(e.message || e).slice(0, 200); try { k.close(); } catch (_) {} }
  const posledna = new Date().toISOString();
  await R.set({ stav, posledna, chyba }, { merge: true });
  await F.set({ mailImap: Object.assign({}, fd.mailImap, { posledna, chyba, stavOk: !chyba, spracovane: ((fd.mailImap || {}).spracovane || 0) + n }) }, { merge: true });
  return { spracovane: n, chyba };
}

module.exports = { zasifruj, odsifruj, over, synchronizuj };
