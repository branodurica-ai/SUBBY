/* SUBBY – Prístupy: pozvánky pre pracovníkov a kolegov (subby.eu) */
let PRI={users:[],poz:[],wv:[],t:0};
const PRI_MOD=[['dopyty','Dopyty'],['uchadzaci','Uchádzači'],['dovolenky','Dovolenky'],['a1','A1 formuláre'],['auta','Autá'],['turnusy','Turnusy'],['zmluvy','Zmluvy'],['banka','Banka (výpisy)'],['freistellung','Freistellung']];
async function priLoad(force){const S=window.SUBBY;if(!S||!S.firm)return;if(!force&&Date.now()-PRI.t<15000)return;PRI.t=Date.now();
  try{const [u,p,w]=await Promise.all([S.fs.collection('users').where('firm','==',S.firm).get(),S.fs.collection('pozvanky').where('firm','==',S.firm).get(),S.fs.collection('firms').doc(S.firm).collection('w_vykazy').get()]);
    PRI.users=u.docs.map(d=>Object.assign({id:d.id},d.data()));PRI.poz=p.docs.map(d=>Object.assign({id:d.id},d.data()));PRI.wv=w.docs.map(d=>Object.assign({id:d.id},d.data()));
    if(location.hash==='#pristupy'&&typeof render==='function')render(true)}catch(e){console.warn(e)}}
function priLink(k,role){return location.origin+(role==='admin'?'/app/':'/hodiny/')+'?pozvanka='+encodeURIComponent(k)}
function priKod(){const a='abcdefghjkmnpqrstuvwxyz23456789';let s='';const r=crypto.getRandomValues(new Uint8Array(10));for(const x of r)s+=a[x%a.length];return s}
async function priNew(wid,meno,role){const S=window.SUBBY;const kod=priKod();
  await S.fs.collection('pozvanky').doc(kod).set({firm:S.firm,role:role||'worker',wid:wid||('u_'+priKod()),meno:meno||'',pouzita:null,vytvorene:new Date().toISOString(),vytvoril:S.meno||''});
  await priLoad(true);priShare(kod,meno,role)}
function priShare(kod,meno,role){if(!role){const p=PRI.poz.find(p=>p.id===kod);role=p&&p.role}const l=priLink(kod,role),t='Ahoj'+(meno?' '+meno.split(' ')[0]:'')+', '+(role==='admin'?'tu je tvoj odkaz do SUBBY: ':'tu je tvoj odkaz do appky SUBBY na zápis hodín: ')+l+' – otvor ho, zaregistruj sa e-mailom'+(role==='admin'?'.':' a pridaj si appku na plochu mobilu.');
  if(navigator.share){navigator.share({text:t}).catch(()=>{})}else{try{navigator.clipboard.writeText(t)}catch(_){}toast('Odkaz skopírovaný – pošlite ho cez WhatsApp alebo SMS.')}}
async function priDel(kod){if(!confirm('Zrušiť túto pozvánku?'))return;await window.SUBBY.fs.collection('pozvanky').doc(kod).delete();priLoad(true)}
async function priRole(uid,role){await window.SUBBY.fs.collection('users').doc(uid).update({role});priLoad(true)}
async function priOff(uid){if(!confirm('Odobrať tomuto účtu prístup do SUBBY?'))return;await window.SUBBY.fs.collection('users').doc(uid).delete();priLoad(true)}

async function priImport(files){const S=window.SUBBY,F=S.fs.collection('firms').doc(S.firm),out=[];
  for(const f of files){let D;try{D=JSON.parse(await f.text())}catch(_){toast('Súbor '+f.name+' nie je export zo SUBBY.');continue}
    if(!D||!D.data||!['subby','hodiny'].includes(D.app)){toast('Súbor '+f.name+' nie je export zo SUBBY.');continue}
    const pre=D.app==='hodiny'?'w_':'';let n=0;const ops=[];
    for(const [c,L] of Object.entries(D.data))for(const x of (L||[])){if(!x||!x.id)continue;const o=Object.assign({},x);delete o.id;ops.push([F.collection(pre+c).doc(String(x.id)),o])}
    for(let i=0;i<ops.length;i+=300){const b=S.fs.batch();for(const [r,o] of ops.slice(i,i+300))b.set(r,o);await b.commit();n+=Math.min(300,ops.length-i)}
    out.push((D.app==='hodiny'?'appka pracovníkov':'SUBBY')+': '+n+' záznamov')}
  if(out.length){toast('Prenesené – '+out.join(', ')+'.');await F.set({nazov:'Equlibri Invest s.r.o.',importovane:new Date().toISOString()},{merge:true});setTimeout(()=>location.reload(),2500)}}
function vPristupy(){priLoad();const S=window.SUBBY||{},e=x=>String(x==null?'':x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const used=new Set(PRI.users.map(u=>u.wid)),open=PRI.poz.filter(p=>!p.pouzita);
  const wNo=PRI.wv.filter(w=>w.meno&&!used.has(w.id));
  const RL={owner:'majiteľ',admin:'vedenie',worker:'pracovník'};
  const FI=S.firma||{},fi=(k,l,full)=>`<div${full?' style="grid-column:1/-1"':''}><label>${l}</label><input data-fk="${k}" value="${e(FI[k]||'')}"></div>`;
  return `<div class="bar"><h2>Prístupy a firma</h2></div>
  <div class="card" style="border:2px solid #5a31f4;box-shadow:0 4px 16px rgba(90,49,244,.12)"><h3>Údaje firmy</h3><div class="note">Tieto údaje sa tlačia na faktúry a prehľady (Freistellung).${FI.plan==='trial'&&FI.trialDo?` Skúšobná doba do ${e(FI.trialDo.split('-').reverse().join('. '))}.`:''}</div>
   <div class="grid" style="margin-top:8px">${fi('nazov','Obchodné meno',1)}${fi('ico','IČO')}${fi('dic','DIČ / USt-IdNr.')}${fi('stnr','St.-Nr. (nemecké daňové číslo)')}${fi('sz','Obchodný register')}${fi('adresa','Ulica a číslo',1)}${fi('mesto','PSČ a mesto')}${fi('krajina','Krajina (na nemeckej faktúre)')}${fi('email','E-mail')}${fi('tel','Telefón')}${fi('iban','IBAN',1)}${fi('bic','BIC/SWIFT')}${fi('banka','Banka')}</div>
   <h3 style="margin-top:18px">Časti SUBBY, ktoré používate</h3><div class="note">Vypnuté časti zmiznú z menu. Dáta v nich zostanú, kedykoľvek ich zapnete späť.</div>
   <div style="display:flex;flex-wrap:wrap;gap:8px 18px;margin-top:8px">${PRI_MOD.map(([k,l])=>`<label style="display:flex;gap:8px;align-items:center;font-weight:500;cursor:pointer"><input type="checkbox" data-mod="${k}" ${(FI.vypnute||[]).includes(k)?'':'checked'} style="width:20px;height:20px;min-height:0;accent-color:var(--y)"> ${l}</label>`).join('')}</div>
   <div class="acts"><button class="pri" onclick="priFirma()">Uložiť údaje firmy</button></div></div>${vMailCard()}
  <div class="card" style="margin-top:12px;border:2px solid #5a31f4;box-shadow:0 4px 16px rgba(90,49,244,.12)"><h3>Pozvať nového pracovníka</h3>
<div class="note">Vytvorí odkaz do appky na hodiny. Pošlite ho pracovníkovi cez WhatsApp/SMS – zaregistruje sa e-mailom a hneď môže zapisovať (po pridelení do partie).</div>
   <div class="grid" style="margin-top:8px"><div><label>Meno a priezvisko</label><input id="priM" placeholder="napr. Ján Novák"></div></div>
   <div class="acts"><button class="pri" onclick="(async()=>{const m=document.getElementById('priM').value.trim();if(!m){toast('Napíšte meno.');return}await priNew(null,m,'worker')})()">Vytvoriť odkaz</button></div></div>
  ${wNo.length?`<div class="card" style="margin-top:12px;border:2px solid #5a31f4;box-shadow:0 4px 16px rgba(90,49,244,.12)"><h3>Pracovníci zo starej appky – ešte nemajú prístup</h3><div class="note">Pošlite každému jeho odkaz. Po registrácii uvidí svoje doterajšie hodiny a faktúry.</div>
   ${wNo.map(w=>{const p=open.find(p=>p.wid===w.id);return `<div class="day" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 0;border-top:1px solid var(--line)"><b style="flex:1">${e(w.meno)}</b>${p?`<button onclick="priShare('${e(p.id)}','${e(w.meno)}')">Poslať odkaz</button>`:`<button class="pri" onclick="priNew('${e(w.id)}','${e(w.meno)}','worker')">Vytvoriť odkaz</button>`}</div>`}).join('')}</div>`:''}
  ${open.length?`<div class="card" style="margin-top:12px;border:2px solid #5a31f4;box-shadow:0 4px 16px rgba(90,49,244,.12)"><h3>Čakajúce pozvánky</h3>${open.map(p=>`<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 0;border-top:1px solid var(--line)"><span style="flex:1"><b>${e(p.meno||'bez mena')}</b> <span class="meta">${e(RL[p.role]||p.role)}</span></span><button onclick="priShare('${e(p.id)}','${e(p.meno||'')}')">Poslať odkaz</button><button onclick="priDel('${e(p.id)}')">Zrušiť</button></div>`).join('')}</div>`:''}
  <div class="card" style="margin-top:12px;border:2px solid #5a31f4;box-shadow:0 4px 16px rgba(90,49,244,.12)"><h3>Kto má prístup</h3>${PRI.users.map(u=>`<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 0;border-top:1px solid var(--line)"><span style="flex:1"><b>${e(u.meno||u.email)}</b><div class="meta">${e(u.email||'')}</div></span><span class="pill">${e(RL[u.role]||u.role)}</span>${u.role!=='owner'&&u.id!==(S.user&&S.user.uid)?`<select onchange="priRole('${e(u.id)}',this.value)" aria-label="Rola"><option value="worker"${u.role==='worker'?' selected':''}>pracovník</option><option value="admin"${u.role==='admin'?' selected':''}>vedenie (vidí SUBBY)</option></select><button onclick="priOff('${e(u.id)}')">Odobrať</button>`:''}</div>`).join('')||'<div class="note">Načítavam…</div>'}</div>
  <div class="card" style="margin-top:12px;border:2px solid #5a31f4;box-shadow:0 4px 16px rgba(90,49,244,.12)"><h3>Pozvať kolegu do vedenia</h3><div class="note">Kolega uvidí celé SUBBY (financie, faktúry, hodiny). Pozývajte len ľudí, ktorým to patrí.</div>
   <div class="grid" style="margin-top:8px"><div><label>Meno</label><input id="priA" placeholder="napr. Ján Novák"></div></div>
   <div class="acts"><button onclick="(async()=>{const m=document.getElementById('priA').value.trim();if(!m){toast('Napíšte meno.');return}await priNew(null,m,'admin')})()">Vytvoriť odkaz pre vedenie</button></div></div>
  <div class="card" style="margin-top:12px;border:2px solid #5a31f4;box-shadow:0 4px 16px rgba(90,49,244,.12)"><h3>Presun zo starej appky</h3><div class="note">Vyberte oba súbory „subby-export-vedenie.json“ a „subby-export-hodiny.json“ zo starých appiek. Existujúce záznamy s rovnakým ID sa prepíšu.</div>
   <div class="acts"><input type="file" accept=".json,application/json" multiple onchange="priImport([...this.files])"></div></div>
  <div class="acts" style="margin-top:12px"><button onclick="subbyLogout()">Odhlásiť sa</button></div>`}

async function priFirma(){const S=window.SUBBY,d={};document.querySelectorAll('[data-fk]').forEach(i=>d[i.dataset.fk]=i.value.trim());d.vypnute=[...document.querySelectorAll('[data-mod]')].filter(i=>!i.checked).map(i=>i.dataset.mod);
  if(!d.nazov){toast('Vyplňte obchodné meno.');return}
  try{await S.fs.collection('firms').doc(S.firm).set(d,{merge:true});S.firma=Object.assign(S.firma||{},d);if(window.subbyApplyFirma)subbyApplyFirma();toast('Údaje firmy uložené');if(typeof render==='function')render(true)}catch(e){toast('Nepodarilo sa uložiť: '+(e.message||e.code))}}

/* ---------- E-maily do SUBBY (AI číta dopyty a životopisy) ---------- */
let MAIL={t:0,mail:null,log:[],ai:null,busy:false};
async function mailLoad(force){const S=window.SUBBY;if(!S||!S.firm||!S.fs)return;if(!force&&Date.now()-MAIL.t<15000)return;MAIL.t=Date.now();
  try{const F=S.fs.collection('firms').doc(S.firm);const [f,l]=await Promise.all([F.get(),F.collection('mail_log').orderBy('kedy','desc').limit(12).get()]);
    MAIL.mail=(f.data()||{}).mail||null;MAIL.log=l.docs.map(d=>Object.assign({id:d.id},d.data()));if(location.hash==='#pristupy'&&typeof render==='function')render(true)}catch(e){console.warn(e)}}
async function mailApi(body){const u=firebase.auth().currentUser;if(!u)throw new Error('Neprihlásený');
  const r=await fetch('/api/mail-setup',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+await u.getIdToken()},body:JSON.stringify(body)});
  const j=await r.json().catch(()=>({chyba:'Server neodpovedá ('+r.status+')'}));if(!r.ok)throw new Error(j.chyba||r.status);MAIL.mail=j.mail;MAIL.ai=j.ai;return j}
async function mailVytvor(){if(MAIL.busy)return;MAIL.busy=true;try{await mailApi({akcia:'vytvor'});toast('Adresa je pripravená.')}catch(e){toast('Nepodarilo sa: '+e.message)}MAIL.busy=false;mailLoad(true)}
async function mailPov(){const v=(document.getElementById('mPov')||{}).value||'';try{await mailApi({akcia:'povoleni',povoleni:v.split(/[\s,;]+/).filter(Boolean)});toast('Uložené.');mailLoad(true)}catch(e){toast('Nepodarilo sa: '+e.message)}}
function mailCopy(x){const a=x||(MAIL.mail||{}).adresa;if(!a)return;try{navigator.clipboard.writeText(a)}catch(_){}toast('Adresa skopírovaná: '+a)}
function vMailCard(){mailLoad();const e=x=>String(x==null?'':x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const m=MAIL.mail,VY={dopyt:['📥','Nový dopyt','#1f9d55'],uchadzac:['🧑‍🔧','Nový uchádzač','#5a31f4'],ine:['·','Nie je dopyt ani uchádzač','#8a87a3'],faktura_vydana:['🧾','Vyšlá faktúra zapísaná','#1f9d55'],faktura_prijata:['🧾','Došlá faktúra zapísaná','#5a31f4'],'faktúra už je v SUBBY':['✓','Faktúra už bola zapísaná','#8a87a3'],potvrdenie:['🔑','Potvrdenie z Gmailu','#d88a00']};
  const pot=MAIL.log.find(x=>x.vysledok==='potvrdenie'&&x.kod&&Date.now()-Date.parse(x.kedy)<3*864e5);
  return `<div class="card" style="margin-top:14px;border:2px solid #5a31f4;box-shadow:0 4px 16px rgba(90,49,244,.12)"><h3>E-maily do SUBBY <span class="pill" style="font-size:12px;vertical-align:2px">AI · Professional</span></h3>
  <div class="note">Preposielajte na túto adresu dopyty od klientov, životopisy uchádzačov a faktúry (aj ako skrytú kópiu pri odosielaní). AI ich prečíta a v SUBBY sa samy objavia v <b>Dopytoch</b>, <b>Uchádzačoch</b> alebo vo <b>Faktúrach</b>. Do vašej schránky SUBBY nevidí, číta len to, čo mu pošlete.</div>
  ${m&&m.adresa?`<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:12px 0;padding:12px 14px;background:#f3efff;border-radius:12px"><b style="font-size:18px;word-break:break-all">${e(m.adresa)}</b><button class="pri" onclick="mailCopy()" style="margin-left:auto">Kopírovať adresu</button></div>
   <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px;margin:-4px 0 12px">${[['dopyty','📥 Dopyty – pre klientov, Werkportal'],['kariera','🧑‍🔧 Uchádzači – do inzerátov'],['faktury','🧾 Faktúry – daj do skrytej kópie (BCC) pri odosielaní']].map(([k,l])=>{const a=m.alias+'+'+k+'@'+m.adresa.split('@')[1];return `<div style="border:1.5px solid #5a31f4;border-radius:12px;padding:8px 12px;display:flex;gap:8px;align-items:center"><div style="flex:1;min-width:0"><small style="color:#6e6c85">${l}</small><br><b style="word-break:break-all">${e(a)}</b></div><button onclick="mailCopy('${e(a)}')" style="min-height:0;padding:5px 10px">Kopírovať</button></div>`}).join('')}</div>
   <div class="note" style="margin:-4px 0 12px">Všetky tri adresy vedú do vašej firmy. Môžete na ne preposielať z viacerých schránok naraz (napr. info@ aj kariera@).</div>
   ${pot?`<div style="padding:12px 14px;border:2px solid #d88a00;background:#fff6e5;border-radius:12px;margin-bottom:12px"><b>Gmail chce potvrdiť preposielanie.</b> Potvrdzovací kód: <b style="font-size:18px;letter-spacing:.05em">${e(pot.kod)}</b> – zadajte ho v Gmaile${pot.link?`, alebo <a href="${e(pot.link)}" target="_blank" rel="noopener">potvrďte kliknutím tu</a>`:''}.</div>`:''}
   <details style="margin-bottom:10px"><summary style="cursor:pointer;font-weight:700">Ako nastaviť preposielanie</summary><div class="note" style="margin-top:6px">
   <b>Najjednoduchšie:</b> dajte túto adresu priamo klientom, do Werkportalu alebo do inzerátov na prácu.<br>
   <b>Gmail:</b> Nastavenia → Zobraziť všetky nastavenia → Preposielanie a POP/IMAP → Pridať adresu na preposielanie → vložte adresu vyššie. Kód na potvrdenie sa ukáže tu v tejto karte. Potom si vytvorte filter (napr. od werkportal.de alebo predmet „Bewerbung“) → „Preposlať na“ túto adresu.<br>
   <b>Outlook:</b> Nastavenia → Pošta → Pravidlá → Pridať pravidlo → podmienka (odosielateľ / predmet) → akcia „Preposlať na“ → túto adresu.<br>
   <b>Ručne:</b> zaujímavý e-mail alebo životopis jednoducho prepošlite na túto adresu.</div></details>
   <label for="mPov">Povolení odosielatelia <small>(nepovinné – ochrana proti spamu; ak je prázdne, prijme sa všetko)</small></label>
   <div style="display:flex;gap:8px;flex-wrap:wrap"><input id="mPov" style="flex:1;min-width:240px" placeholder="napr. @werkportal.de, @vasafirma.sk, jan@klient.de" value="${e((m.povoleni||[]).join(', '))}"><button onclick="mailPov()">Uložiť</button></div>
   <div class="note" style="margin-top:4px">Pri ručnom preposielaní pridajte aj doménu vašej firmy – preposlaný mail príde od vás.</div>
   ${MAIL.log.length?`<h4 style="margin:16px 0 6px">Posledné prijaté e-maily</h4><div style="display:flex;flex-direction:column;gap:4px">${MAIL.log.map(x=>{const v=VY[x.vysledok]||['⚠️',x.vysledok||'?','#c0392b'];return `<div style="display:flex;gap:10px;align-items:baseline;padding:6px 0;border-bottom:1px solid var(--line);font-size:14px"><span>${v[0]}</span><span style="flex:1;min-width:0"><b>${e(x.predmet||'(bez predmetu)')}</b><br><small style="color:#6e6c85">${e(x.od)} · ${e(new Date(x.kedy).toLocaleString('sk-SK',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'}))}</small></span><span style="color:${v[2]};font-weight:700;white-space:nowrap">${e(v[1])}</span></div>`}).join('')}</div>`:'<div class="note" style="margin-top:12px">Zatiaľ neprišiel žiadny e-mail.</div>'}`
  :`<div class="acts"><button class="pri" onclick="mailVytvor()">Vytvoriť adresu pre našu firmu</button></div>`}</div>`}
