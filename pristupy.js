/* SUBBY – Prístupy: pozvánky pre pracovníkov a kolegov (subby.eu) */
let PRI={users:[],poz:[],wv:[],t:0};
const PRI_MOD=[['dopyty','Dopyty (z e-mailu)'],['uchadzaci','Uchádzači'],['dovolenky','Dovolenky'],['a1','A1 formuláre'],['auta','Autá'],['turnusy','Turnusy'],['zmluvy','Zmluvy'],['banka','Banka (výpisy)'],['freistellung','Freistellung']];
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
   <div class="acts"><button class="pri" onclick="priFirma()">Uložiť údaje firmy</button></div></div>
  <div class="card" style="margin-top:12px;border:2px solid #5a31f4;box-shadow:0 4px 16px rgba(90,49,244,.12)"><h3>Pozvať nového pracovníka</h3>
<div class="note">Vytvorí odkaz do appky na hodiny. Pošlite ho pracovníkovi cez WhatsApp/SMS – zaregistruje sa e-mailom a hneď môže zapisovať (po pridelení do partie).</div>
   <div class="grid" style="margin-top:8px"><div><label>Meno a priezvisko</label><input id="priM" placeholder="napr. Ján Novák"></div></div>
   <div class="acts"><button class="pri" onclick="(async()=>{const m=document.getElementById('priM').value.trim();if(!m){toast('Napíšte meno.');return}await priNew(null,m,'worker')})()">Vytvoriť odkaz</button></div></div>
  ${wNo.length?`<div class="card" style="margin-top:12px;border:2px solid #5a31f4;box-shadow:0 4px 16px rgba(90,49,244,.12)"><h3>Pracovníci zo starej appky – ešte nemajú prístup</h3><div class="note">Pošlite každému jeho odkaz. Po registrácii uvidí svoje doterajšie hodiny a faktúry.</div>
   ${wNo.map(w=>{const p=open.find(p=>p.wid===w.id);return `<div class="day" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 0;border-top:1px solid var(--line)"><b style="flex:1">${e(w.meno)}</b>${p?`<button onclick="priShare('${e(p.id)}','${e(w.meno)}')">Poslať odkaz</button>`:`<button class="pri" onclick="priNew('${e(w.id)}','${e(w.meno)}','worker')">Vytvoriť odkaz</button>`}</div>`}).join('')}</div>`:''}
  ${open.length?`<div class="card" style="margin-top:12px;border:2px solid #5a31f4;box-shadow:0 4px 16px rgba(90,49,244,.12)"><h3>Čakajúce pozvánky</h3>${open.map(p=>`<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 0;border-top:1px solid var(--line)"><span style="flex:1"><b>${e(p.meno||'bez mena')}</b> <span class="meta">${e(RL[p.role]||p.role)}</span></span><button onclick="priShare('${e(p.id)}','${e(p.meno||'')}')">Poslať odkaz</button><button onclick="priDel('${e(p.id)}')">Zrušiť</button></div>`).join('')}</div>`:''}
  <div class="card" style="margin-top:12px;border:2px solid #5a31f4;box-shadow:0 4px 16px rgba(90,49,244,.12)"><h3>Kto má prístup</h3>${PRI.users.map(u=>`<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 0;border-top:1px solid var(--line)"><span style="flex:1"><b>${e(u.meno||u.email)}</b><div class="meta">${e(u.email||'')}</div></span><span class="pill">${e(RL[u.role]||u.role)}</span>${u.role!=='owner'&&u.id!==(S.user&&S.user.uid)?`<select onchange="priRole('${e(u.id)}',this.value)" aria-label="Rola"><option value="worker"${u.role==='worker'?' selected':''}>pracovník</option><option value="admin"${u.role==='admin'?' selected':''}>vedenie (vidí SUBBY)</option></select><button onclick="priOff('${e(u.id)}')">Odobrať</button>`:''}</div>`).join('')||'<div class="note">Načítavam…</div>'}</div>
  <div class="card" style="margin-top:12px;border:2px solid #5a31f4;box-shadow:0 4px 16px rgba(90,49,244,.12)"><h3>Pozvať kolegu do vedenia</h3><div class="note">Kolega uvidí celé SUBBY (financie, faktúry, hodiny). Pozývajte len ľudí, ktorým to patrí.</div>
   <div class="grid" style="margin-top:8px"><div><label>Meno</label><input id="priA" placeholder="napr. Kristián Ďurica"></div></div>
   <div class="acts"><button onclick="(async()=>{const m=document.getElementById('priA').value.trim();if(!m){toast('Napíšte meno.');return}await priNew(null,m,'admin')})()">Vytvoriť odkaz pre vedenie</button></div></div>
  <div class="card" style="margin-top:12px;border:2px solid #5a31f4;box-shadow:0 4px 16px rgba(90,49,244,.12)"><h3>Presun zo starej appky</h3><div class="note">Vyberte oba súbory „subby-export-vedenie.json“ a „subby-export-hodiny.json“ zo starých appiek. Existujúce záznamy s rovnakým ID sa prepíšu.</div>
   <div class="acts"><input type="file" accept=".json,application/json" multiple onchange="priImport([...this.files])"></div></div>
  <div class="acts" style="margin-top:12px"><button onclick="subbyLogout()">Odhlásiť sa</button></div>`}

async function priFirma(){const S=window.SUBBY,d={};document.querySelectorAll('[data-fk]').forEach(i=>d[i.dataset.fk]=i.value.trim());d.vypnute=[...document.querySelectorAll('[data-mod]')].filter(i=>!i.checked).map(i=>i.dataset.mod);
  if(!d.nazov){toast('Vyplňte obchodné meno.');return}
  try{await S.fs.collection('firms').doc(S.firm).set(d,{merge:true});S.firma=Object.assign(S.firma||{},d);if(window.subbyApplyFirma)subbyApplyFirma();toast('Údaje firmy uložené');if(typeof render==='function')render(true)}catch(e){toast('Nepodarilo sa uložiť: '+(e.message||e.code))}}
