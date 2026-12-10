/* Spoločné pre serverové funkcie SUBBY (Vercel). Kľúče sú iba v nastaveniach Vercelu. */
const admin = require('firebase-admin');

function db() {
  if (!admin.apps.length) {
    // Kľúč môže byť vo Verceli omylom vložený dvakrát za sebou – prečítame len prvý JSON objekt.
    const raw = String(process.env.FIREBASE_SERVICE_ACCOUNT || '{}').trim();
    let sa; try { sa = JSON.parse(raw); } catch (e) { const m = /position (\d+)/.exec(e.message); if (!m) throw e; sa = JSON.parse(raw.slice(0, +m[1])); }
    if (!sa.project_id) throw new Error('Chýba FIREBASE_SERVICE_ACCOUNT');
    admin.initializeApp({ credential: admin.credential.cert(sa) });
  }
  return admin.firestore();
}

/* Overí prihláseného človeka z appky a vráti {uid, firm, role}. */
async function whoIs(req) {
  const h = String(req.headers.authorization || '');
  const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!tok) throw Object.assign(new Error('Neprihlásený'), { code: 401 });
  db();
  const t = await admin.auth().verifyIdToken(tok);
  const u = (await admin.firestore().doc('users/' + t.uid).get()).data() || {};
  if (!u.firm) throw Object.assign(new Error('Účet bez firmy'), { code: 403 });
  return { uid: t.uid, firm: u.firm, role: u.role, email: t.email || '' };
}

/* Balík, ktorý má AI (Professional, Enterprise, skúšobná doba, interné, zdarma). */
async function maAI(firm) {
  const b = (await db().doc('billing/' + firm).get()).data();
  if (!b) return true; // staré firmy bez záznamu
  const now = Date.now(), ms = x => (x && x.toMillis ? x.toMillis() : Date.parse(x || '') || 0);
  if (['internal', 'free'].includes(b.status)) return true;
  if (b.status === 'trial') return ms(b.trialEnd) > now;
  const plat = b.status === 'active' || (b.status === 'past_due' && ms(b.graceUntil) > now) || (b.status === 'canceled' && ms(b.paidUntil) > now);
  return plat && ['professional', 'enterprise'].includes(b.plan);
}

const slug = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/\b(s\.?\s?r\.?\s?o\.?|a\.?\s?s\.?|spol|gmbh|ug|kg|ag|ltd|sro)\b/g, ' ')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'firma';

const json = (res, code, o) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)); };

/* Surové telo požiadavky (potrebné na overenie podpisu) – čítame stream skôr, než ho Vercel rozparsuje. */
async function rawBody(req) {
  if (req.readable !== false && !req.readableEnded) { const ch = []; for await (const c of req) ch.push(c); if (ch.length) return Buffer.concat(ch); }
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return Buffer.from(req.body);
  return Buffer.from(req.body ? JSON.stringify(req.body) : '');
}

module.exports = { admin, db, whoIs, maAI, slug, json, rawBody, DOMENA: process.env.SUBBY_MAIL_DOMAIN || 'in.subby.eu' };
