/* SUBBY – Predplatné a platby (firma) + Super Admin (majiteľ SUBBY) */
const BIL={users:null,t:0,sa:null,saT:0,cennik:false};
const bEsc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const bMs=v=>v&&typeof v.toMillis==='function'?v.toMillis():v?new Date(v).getTime():0;
const bD=v=>{const m=bMs(v);return m?new Date(m).toLocaleDateString('sk-SK'):'–'};
const bDni=n=>n+' '+(n===1?'deň':n>1&&n<5?'dni':'dní');
const STAV={trial:'Skúšobné obdobie',active:'Aktívne',past_due:'Neúspešná platba',canceled:'Zrušené',paused:'Pozastavené',free:'Bezplatné',internal:'Interné',legacy:'Bez predplatného',trial_end:'Skúšobné obdobie skončilo',past_due_end:'Neuhradené',canceled_end:'Skončené'};
async function bilUsers(force){const S=window.SUBBY;if(!S||!S.firm)return;if(!force&&BIL.users&&Date.now()-BIL.t<20000)return;BIL.t=Date.now();
  try{const u=await S.fs.collection('users').where('firm','==',S.firm).get();BIL.users=u.docs.map(d=>d.data());if(location.hash==='#predplatne'&&typeof render==='function')render(true)}catch(e){console.warn(e)}}
function bilApiReady(){return !!(window.SUBBY_STRIPE&&window.SUBBY_STRIPE.ready)}
if(!window.SUBBY_STRIPE&&!/demo/.test(location.pathname)){window.SUBBY_STRIPE={ready:false};fetch('/api/stripe-stav').then(r=>r.json()).then(j=>{window.SUBBY_STRIPE=j;if(location.hash==='#predplatne'&&typeof render==='function')render(true)}).catch(()=>{})}
async function bilApi(path,body){const S=window.SUBBY;const tok=await S.auth.currentUser.getIdToken();
  const r=await fetch('/api/'+path,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+tok},body:JSON.stringify(body||{})});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||('Chyba '+r.status));return j}
function bilCta(p,iv){return `<button type="button" class="spcta" data-bplan="${p.id}" data-biv="${iv}">Vybrať ${bEsc(p.nazov)}</button>`}
function vPredplatne(){const S=window.SUBBY,P=window.SUBBY_PLANS;if(!S||!P)return '<div class="empty">Načítavam…</div>';
  bilUsers();
  if(!['owner'].includes(S.role)&&!S.sup)return '<div class="empty">Predplatné a platby vidí iba majiteľ firmy.</div>';
  const b=S.billing||{},st=S.billState(),plan=P.byId(b.plan),aktiv=(BIL.users||[]).filter(u=>u.role==='worker'&&!u.archiv).length;
  const lim=plan?plan.limit:(st.status==='trial'?null:null),pct=lim?Math.min(100,Math.round(aktiv/lim*100)):0;
  const cena=plan?(b.interval==='rocne'?P.rocne(plan):plan.cena):0;
  const pill=`<span class="pill ${st.active?'p-ok':'p-bad'}">${bEsc(STAV[st.status]||st.status)}</span>`;
  const radok=(k,v)=>`<div style="display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--line,#eee)"><span style="color:var(--mut,#6e6c85)">${k}</span><b style="text-align:right">${v}</b></div>`;
  return `<div class="bar"><h2>Predplatné a platby</h2></div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px">
  <div class="card" style="border:2px solid #5a31f4"><h3 style="margin:0 0 8px">Aktuálny stav</h3>
   ${radok('Balík',plan?bEsc(plan.nazov):st.status==='trial'?'Skúšobné obdobie (všetky funkcie)':st.status==='internal'?'Interný účet':st.status==='legacy'?'—':'—')}
   ${radok('Stav',pill)}
   ${st.status==='trial'?radok('Skúšobné obdobie do',bD(b.trialEnd)+' · zostáva '+bDni(st.dni)):''}
   ${plan?radok('Cena',P.eur(cena)+(b.interval==='rocne'?' ročne':' mesačne')+' bez DPH'):''}
   ${b.nextPayment?radok('Nasledujúca platba',bD(b.nextPayment)):''}
   ${b.status==='active'?radok('Automatické obnovenie',b.cancelAtEnd?'vypnuté – skončí '+bD(b.paidUntil):'zapnuté'):''}
   ${b.status==='canceled'?radok('Funguje do',bD(b.paidUntil)):''}
   ${b.cardLast4?radok('Platobná metóda',bEsc((b.cardBrand||'karta').toUpperCase())+' •••• '+bEsc(b.cardLast4)):''}
  </div>
  <div class="card" style="border:2px solid #5a31f4"><h3 style="margin:0 0 8px">Pracovníci</h3>
   <div style="font-size:28px;font-weight:800">${BIL.users?aktiv:'…'}${lim?` <span style="font-size:16px;color:var(--mut,#6e6c85)">/ ${lim}</span>`:''}</div>
   <div class="note" style="margin:2px 0 10px">${lim?'aktívnych pracovníkov z limitu balíka':'aktívnych pracovníkov s appkou'}</div>
   ${lim?`<div style="height:12px;background:#ece9f8;border-radius:999px;overflow:hidden"><div style="width:${pct}%;height:100%;background:${pct>=100?'#c0392b':pct>=80?'#e0a100':'#5a31f4'}"></div></div><div class="note" style="margin-top:6px">${pct>=100?'Limit je naplnený – na ďalších pracovníkov treba vyšší balík.':pct>=80?'Blížite sa k limitu balíka.':'Využitie limitu '+pct+' %'}</div>`:''}
  </div></div>
  <div class="card" style="margin-top:14px;border:2px solid #5a31f4"><h3 style="margin:0 0 8px">Správa predplatného</h3>
   <div class="acts" style="flex-wrap:wrap">
    <button class="pri" id="bilCen">${st.active&&b.status==='active'?'Zmeniť predplatné':'Vybrať predplatné'}</button>
    <button id="bilPortal"${b.stripeCustomer?'':' disabled title="Dostupné po prvej platbe"'}>Platobná metóda a faktúry</button>
    <a class="btn" href="#pristupy">Upraviť fakturačné údaje</a>
    ${b.status==='active'&&!b.cancelAtEnd?'<button id="bilZrus"'+(b.stripeCustomer?'':' disabled')+'>Zrušiť predplatné</button>':''}
   </div>
   <div class="note" style="margin-top:8px">Platby, faktúry na stiahnutie, zmenu karty a zrušenie spravujete v zabezpečenom portáli Stripe. Platobné údaje SUBBY neukladá.</div>
   ${bilApiReady()?'':'<div class="note" style="margin-top:8px;padding:10px 12px;background:#fff8e6;border-radius:10px">Platby kartou práve spúšťame. Ak si chcete predplatné aktivovať hneď, napíšte nám na <a href="mailto:info@subby.eu?subject=Aktiv%C3%A1cia%20predplatn%C3%A9ho%20SUBBY">info@subby.eu</a> – aktivujeme ho ručne a pošleme faktúru.</div>'}
  </div>
  <div class="card" style="margin-top:14px;border:2px solid #5a31f4"><h3 style="margin:0 0 4px">Údaje a GDPR</h3><div class="note" style="margin:0">Po skončení skúšobného obdobia alebo predplatného sa vaše údaje nevymažú – účet sa prepne iba na čítanie a údaje si môžete prezerať aj exportovať (Systém → História a záloha). Údaje neaktívneho účtu vymažeme najskôr 12 mesiacov po skončení predplatného a vopred vás na to upozorníme e-mailom.</div></div>
  <div id="bilCenW" style="margin-top:18px${BIL.cennik?'':';display:none'}"><h2 style="text-align:center;margin:10px 0 4px">Jeden systém. Celá vaša firma.</h2><p style="text-align:center;color:var(--mut,#6e6c85);margin:0 0 18px">Vyberte si plán, ktorý rastie spolu s vašou firmou.</p><div id="bilCen2"></div></div>`}
function bilAfter(){const w=document.getElementById('bilCen2');if(w&&!w.dataset.d&&window.SUBBY_PLANS){w.dataset.d=1;SUBBY_PLANS.render(w,{theme:'light',cta:bilCta})}}
async function bilChoose(plan,iv){const S=window.SUBBY,P=window.SUBBY_PLANS,p=P.byId(plan);
  const aktiv=(BIL.users||[]).filter(u=>u.role==='worker'&&!u.archiv).length;
  if(aktiv>p.limit){alert(`Máte ${aktiv} aktívnych pracovníkov, balík ${p.nazov} povoľuje ${p.limit}. Vyberte vyšší balík alebo archivujte pracovníkov.`);return}
  if(!bilApiReady()){location.href='mailto:info@subby.eu?subject='+encodeURIComponent('Aktivácia predplatného SUBBY – '+p.nazov)+'&body='+encodeURIComponent(`Dobrý deň,\n\nchceme aktivovať balík ${p.nazov} (${iv==='rocne'?'ročná platba '+P.eur(P.rocne(p)):'mesačne '+P.eur(p.cena)} bez DPH).\nFirma: ${(S.firma||{}).nazov||''}, IČO ${(S.firma||{}).ico||''}\n\nĎakujeme`);return}
  try{const j=await bilApi('checkout',{plan,interval:iv});if(j.zmenene){if(typeof toast==='function')toast('Balík zmenený na '+p.nazov+'. Rozdiel sa zúčtuje v ďalšej faktúre.');BIL.cennik=false;return}location.href=j.url}catch(e){alert('Platbu sa nepodarilo otvoriť: '+e.message)}}
document.addEventListener('click',async e=>{const t=e.target.closest&&e.target.closest('#bilCen,#bilPortal,#bilZrus,[data-bplan]');if(!t)return;
  if(t.id==='bilCen'){BIL.cennik=true;const w=document.getElementById('bilCenW');if(w){w.style.display='';bilAfter();w.scrollIntoView({behavior:'smooth'})}return}
  if(t.dataset.bplan){bilChoose(t.dataset.bplan,t.dataset.biv);return}
  if(t.id==='bilPortal'||t.id==='bilZrus'){try{const j=await bilApi('portal',{});location.href=j.url}catch(err){alert('Portál sa nepodarilo otvoriť: '+err.message)}}});
new MutationObserver(()=>{if(location.hash==='#predplatne')bilAfter()}).observe(document.documentElement,{childList:true,subtree:true});

/* ================= SUPER ADMIN ================= */
async function saLoad(force){const S=window.SUBBY;if(!S||!S.sup)return;if(!force&&BIL.sa&&Date.now()-BIL.saT<30000)return;BIL.saT=Date.now();
  try{const [f,b,u,a]=await Promise.all([S.fs.collection('firms').get(),S.fs.collection('billing').get(),S.fs.collection('users').get(),S.fs.collection('audit').orderBy('kedy','desc').limit(60).get().catch(()=>({docs:[]}))]);
    const B={};b.docs.forEach(d=>B[d.id]=d.data());const U={};u.docs.forEach(d=>{const x=d.data();(U[x.firm]=U[x.firm]||[]).push(x)});
    BIL.sa={firms:f.docs.map(d=>Object.assign({id:d.id},d.data(),{bill:B[d.id]||null,users:U[d.id]||[]})),audit:a.docs.map(d=>d.data())};
    if(location.hash==='#superadmin'&&typeof render==='function')render(true)}catch(e){BIL.sa={err:e.message||String(e)};if(typeof render==='function')render(true)}}
function saState(b){if(!b)return 'legacy';const n=Date.now(),s=b.status;if(s==='trial')return bMs(b.trialEnd)>n?'trial':'trial_end';if(s==='past_due')return bMs(b.graceUntil)>n?'past_due':'past_due_end';if(s==='canceled')return bMs(b.paidUntil)>n?'canceled':'canceled_end';return s}
function vSuper(){const S=window.SUBBY,P=window.SUBBY_PLANS;if(!S||!S.sup)return '<div class="empty">Nemáte prístup.</div>';
  saLoad();const D=BIL.sa;if(!D)return '<div class="empty">Načítavam firmy…</div>';if(D.err)return `<div class="empty">Chyba: ${bEsc(D.err)}<br>Skontrolujte, či sú zverejnené nové pravidlá databázy.</div>`;
  const F=D.firms,st=F.map(f=>saState(f.bill));const cnt=s=>st.filter(x=>s.includes(x)).length;
  const mrrOf=b=>{const p=b&&P.byId(b.plan);if(!p||b.status!=='active')return 0;return b.cenaInd?+b.cenaInd:(b.interval==='rocne'?P.rocne(p)/12:p.cena)};
  const MRR=F.reduce((a,f)=>a+mrrOf(f.bill),0),plat=cnt(['active']),nov=F.filter(f=>Date.now()-new Date(f.vytvorene||0).getTime()<30*864e5).length;
  const konv=(()=>{const z=F.filter(f=>f.bill&&!['internal','free'].includes(f.bill.status)).length;return z?Math.round(plat/z*100):0})();
  const kpi=(t,v)=>`<div class="card" style="border:2px solid #5a31f4;padding:14px"><div class="note" style="margin:0">${t}</div><div style="font-size:24px;font-weight:800">${v}</div></div>`;
  const perPlan=P.PLANS.map(p=>{const L=F.filter(f=>f.bill&&f.bill.status==='active'&&f.bill.plan===p.id);return `<tr><td>${p.nazov}</td><td>${L.length}</td><td>${P.eur(L.reduce((a,f)=>a+mrrOf(f.bill),0))}</td></tr>`}).join('');
  return `<div class="bar"><h2>Super Admin</h2><button id="saRe">Obnoviť</button></div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px">
   ${kpi('Registrované firmy',F.length)}${kpi('V skúšobnom období',cnt(['trial']))}${kpi('Platiace',plat)}${kpi('Neaktívne',cnt(['trial_end','past_due_end','canceled_end','paused']))}
   ${kpi('Zrušené predplatné',cnt(['canceled','canceled_end']))}${kpi('Neúspešné platby',cnt(['past_due','past_due_end']))}${kpi('MRR',P.eur(MRR))}${kpi('ARR',P.eur(MRR*12))}
   ${kpi('Priemer na platiacu firmu',P.eur(plat?MRR/plat:0))}${kpi('Konverzia skúška → platba',konv+' %')}${kpi('Nové registrácie (30 dní)',nov)}${kpi('Bezplatné / interné',cnt(['free','internal']))}
  </div>
  <div class="card" style="margin-top:14px;border:2px solid #5a31f4"><h3 style="margin:0 0 8px">Príjmy podľa balíkov (MRR)</h3><table style="width:100%;border-collapse:collapse"><tr style="text-align:left"><th>Balík</th><th>Firmy</th><th>MRR</th></tr>${perPlan}</table><div class="note">Celkový obrat a história platieb sa doplnia zo Stripe po spustení platieb.</div></div>
  <div class="card" style="margin-top:14px;border:2px solid #5a31f4"><h3 style="margin:0 0 8px">Firmy (${F.length})</h3>
  ${F.sort((a,b)=>String(b.vytvorene||'').localeCompare(String(a.vytvorene||''))).map(f=>{const b=f.bill,s=saState(b),p=b&&P.byId(b.plan),w=f.users.filter(u=>u.role==='worker').length;
   return `<div data-saf="${bEsc(f.id)}" style="padding:12px 0;border-bottom:1px solid var(--line,#eee)"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><b>${bEsc(f.nazov||f.id)}</b><span class="pill ${['active','free','internal','trial','legacy'].includes(s)?'p-ok':'p-bad'}">${bEsc(STAV[s]||s)}</span>${p?`<span class="pill">${p.nazov}${b.interval==='rocne'?' · ročne':''}</span>`:''}<span class="note" style="margin:0">IČO ${bEsc(f.ico||'–')} · ${bEsc(f.email||'')} · ${w} prac. · založená ${bD(f.vytvorene)}${b&&b.status==='trial'?' · skúška do '+bD(b.trialEnd):''}</span></div>
   <div class="acts" style="flex-wrap:wrap;margin-top:6px"><button data-sa="trial14">+14 dní skúšky</button><select data-sa-plan aria-label="Balík"><option value="">Prideliť balík…</option>${P.PLANS.map(p=>`<option value="${p.id}">${p.nazov}</option>`).join('')}</select><button data-sa="free">Bezplatne</button><button data-sa="internal">Interná</button>${s==='paused'?'<button data-sa="unpause">Obnoviť</button>':'<button data-sa="pause">Pozastaviť</button>'}<button data-sa="cena">Individuálna cena</button></div></div>`}).join('')}</div>
  <div class="card" style="margin-top:14px;border:2px solid #5a31f4"><h3 style="margin:0 0 8px">Auditná história</h3>${D.audit.length?D.audit.map(a=>`<div class="note" style="margin:0;padding:4px 0;border-bottom:1px solid var(--line,#eee)">${bEsc(new Date(a.kedy).toLocaleString('sk-SK'))} · <b>${bEsc(a.firmaNazov||a.firm)}</b> · ${bEsc(a.akcia)} ${bEsc(a.detail||'')}</div>`).join(''):'<div class="note">Zatiaľ žiadne zásahy.</div>'}
  <div class="note" style="margin-top:8px">Zľavové a promo kódy sa vytvárajú v Stripe (Produkty → Kupóny) a zákazník ich zadá pri platbe – po spustení platieb.</div></div>`}
async function saDo(fid,akcia,extra){const S=window.SUBBY,f=(BIL.sa.firms||[]).find(x=>x.id===fid);if(!f)return;const ref=S.fs.collection('billing').doc(fid),b=f.bill||{};
  const T=d=>firebase.firestore.Timestamp.fromDate(d);let ch={},det='';
  if(akcia==='trial14'){const base=Math.max(Date.now(),bMs(b.trialEnd));ch={status:'trial',plan:b.plan&&b.status!=='trial'?b.plan:'trial',trialEnd:T(new Date(base+14*864e5))};det='skúška do '+new Date(base+14*864e5).toLocaleDateString('sk-SK')}
  if(akcia==='plan'){ch={status:'active',plan:extra.plan,interval:extra.interval||'mesacne',manual:true,aktivovane:new Date().toISOString()};det=extra.plan+' ('+(extra.interval||'mesacne')+', ručne)'}
  if(akcia==='free'){ch={status:'free',plan:b.plan&&b.plan!=='trial'?b.plan:'enterprise'};det='bezplatné predplatné'}
  if(akcia==='internal'){ch={status:'internal',plan:'enterprise'};det='interný účet'}
  if(akcia==='pause'){ch={status:'paused',predPauzou:b.status||'legacy'};det='pozastavené'}
  if(akcia==='unpause'){ch={status:b.predPauzou&&b.predPauzou!=='legacy'&&b.predPauzou!=='paused'?b.predPauzou:'active'};det='obnovené'}
  if(akcia==='cena'){const v=prompt('Individuálna mesačná cena bez DPH (€), prázdne = zrušiť:',b.cenaInd||'');if(v===null)return;ch={cenaInd:v.trim()?parseFloat(v.replace(',','.'))||0:null};det='individuálna cena '+(v||'zrušená')}
  try{if(f.bill)await ref.update(ch);else await ref.set(Object.assign({plan:'trial',status:'trial',trialEnd:T(new Date())},ch));
    await S.fs.collection('audit').add({kedy:new Date().toISOString(),kto:S.user&&S.user.email,firm:fid,firmaNazov:f.nazov||'',akcia:{trial14:'Predĺženie skúšky',plan:'Pridelenie balíka',free:'Bezplatné',internal:'Interná',pause:'Pozastavenie',unpause:'Obnovenie',cena:'Individuálna cena'}[akcia],detail:det});
    if(typeof toast==='function')toast('Uložené: '+det);saLoad(true)}catch(e){alert('Nepodarilo sa: '+(e.message||e.code))}}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-sa],#saRe');if(!b)return;if(b.id==='saRe'){saLoad(true);return}const fid=b.closest('[data-saf]').dataset.saf;
  if(['pause','internal','free'].includes(b.dataset.sa)&&!confirm('Naozaj? '+b.textContent))return;saDo(fid,b.dataset.sa)});
document.addEventListener('change',e=>{const s=e.target.closest&&e.target.closest('[data-sa-plan]');if(!s||!s.value)return;const fid=s.closest('[data-saf]').dataset.saf;const iv=confirm('Ročná platba? (OK = ročne, Zrušiť = mesačne)')?'rocne':'mesacne';saDo(fid,'plan',{plan:s.value,interval:iv});s.value=''});
