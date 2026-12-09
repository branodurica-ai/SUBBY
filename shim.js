/* SUBBY runtime: nahrádza claude.use(...) z artifactov – Firebase (prihlásenie + databáza). */
(function(){
  const CFG={apiKey:"AIzaSyD7CZABtQwwPCnJoZ4m7v7DfzcnF0FUf_8",authDomain:"subby-6fcde.firebaseapp.com",projectId:"subby-6fcde",storageBucket:"subby-6fcde.firebasestorage.app",messagingSenderId:"234761841346",appId:"1:234761841346:web:9da66620178ca98cb2295b"};
  const APP=document.currentScript&&document.currentScript.dataset.app||'subby'; // 'subby' = vedenie, 'hodiny' = pracovníci
  if(/(^|\.)subby\.eu$|\.vercel\.app$/.test(location.hostname))CFG.authDomain=location.hostname;
  firebase.initializeApp(CFG);
  const auth=firebase.auth(),fs=firebase.firestore();
  /* Firestore nepodporuje pole v poli (napr. bankové pohyby) → zabalíme {__a:[...]} a pri čítaní rozbalíme */
  (function(){const F=firebase.firestore;
    const isPlain=v=>v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype;
    const enc=(v,inArr)=>{if(Array.isArray(v)){const a=v.map(x=>enc(x,true));return inArr?{__a:a}:a}if(isPlain(v)){const o={};for(const k in v)o[k]=enc(v[k],false);return o}return v};
    const dec=v=>{if(Array.isArray(v))return v.map(dec);if(isPlain(v)){const ks=Object.keys(v);if(ks.length===1&&ks[0]==='__a'&&Array.isArray(v.__a))return v.__a.map(dec);const o={};for(const k of ks)o[k]=dec(v[k]);return o}return v};
    const wrapW=(P,m)=>{const o=P[m];P[m]=function(...a){const i=this instanceof F.DocumentReference?0:1;if(isPlain(a[i]))a[i]=enc(a[i],false);return o.apply(this,a)}};
    wrapW(F.DocumentReference.prototype,'set');wrapW(F.DocumentReference.prototype,'update');
    wrapW(F.WriteBatch.prototype,'set');wrapW(F.WriteBatch.prototype,'update');
    wrapW(F.Transaction.prototype,'set');wrapW(F.Transaction.prototype,'update');
    const od=F.DocumentSnapshot.prototype.data;F.DocumentSnapshot.prototype.data=function(...a){const d=od.apply(this,a);return d&&dec(d)};
    if(F.QueryDocumentSnapshot&&F.QueryDocumentSnapshot.prototype.hasOwnProperty('data')){const oq=F.QueryDocumentSnapshot.prototype.data;F.QueryDocumentSnapshot.prototype.data=function(...a){const d=oq.apply(this,a);return d&&dec(d)}}
    const CR=F.CollectionReference.prototype,oa=CR.add;CR.add=function(d){return oa.call(this,isPlain(d)?enc(d,false):d)};
  })();
  try{fs.enablePersistence({synchronizeTabs:true}).catch(()=>{})}catch(_){}
  const qs=new URLSearchParams(location.search);
  if(qs.get('pozvanka'))try{localStorage.setItem('subby_pozvanka',qs.get('pozvanka'))}catch(_){}
  let resolveReady;const ready=new Promise(r=>resolveReady=r);
  const S=window.SUBBY={app:APP,firm:null,role:null,wid:null,user:null,fs,auth};

  /* ---------- prihlasovacia obrazovka ---------- */
  const css=`#sbL{position:fixed;inset:0;z-index:2000;background:#f4f3fa;display:grid;place-items:center;font:15px/1.5 'Plus Jakarta Sans',system-ui,-apple-system,'Segoe UI',sans-serif;color:#17162a;padding:16px}
  #sbL .bx{background:#fff;border-radius:20px;box-shadow:0 10px 40px rgba(40,20,120,.12);padding:28px 26px;width:100%;max-width:400px}
  #sbL .lg{width:52px;height:52px;border-radius:15px;background:linear-gradient(135deg,#5a31f4,#7b5cff);color:#fff;font:800 28px/52px system-ui;text-align:center;margin-bottom:14px}
  #sbL h1{margin:0 0 4px;font-size:22px}#sbL p{margin:0 0 16px;color:#6e6c85;font-size:14px}
  #sbL label{display:block;font-size:13px;font-weight:600;color:#4a4860;margin:10px 0 4px}
  #sbL input{width:100%;box-sizing:border-box;min-height:46px;border:1px solid #dcd9ea;border-radius:12px;padding:0 12px;font:inherit}
  #sbL button{width:100%;min-height:46px;border-radius:12px;border:0;font:600 15px system-ui;cursor:pointer;margin-top:14px}
  #sbL .pri{background:#5a31f4;color:#fff}#sbL .g{background:#fff;border:1px solid #dcd9ea;color:#17162a;display:flex;align-items:center;justify-content:center;gap:8px}
  #sbL .ln{background:none;color:#5a31f4;min-height:0;margin-top:10px;font-weight:600;font-size:14px}
  #sbL .er{color:#c62f2f;font-size:13px;margin-top:10px;min-height:1em}#sbL .or{text-align:center;color:#9a98ae;font-size:12px;margin:14px 0 0}`;
  function loginUI(msg){
    let el=document.getElementById('sbL');if(!el){const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);el=document.createElement('div');el.id='sbL';document.body.appendChild(el)}
    const reg=el.dataset.reg==='1';
    el.innerHTML=`<div class="bx"><div class="lg">S</div><h1>SUBBY</h1><p>${APP==='hodiny'?'Freelancer':'Firemný klient'} · ${reg?'vytvorte si účet':'prihláste sa'}</p>
    <form id="sbF"><label>E-mail</label><input name="e" type="email" autocomplete="email" required>
    <label>Heslo</label><input name="p" type="password" autocomplete="${reg?'new-password':'current-password'}" minlength="6" required>
    <button class="pri">${reg?'Vytvoriť účet':'Prihlásiť sa'}</button></form>
    <div class="or">alebo</div><button class="g" id="sbG"><svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 38.2 44 33 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>Pokračovať cez Google</button>
    <button class="ln" id="sbR">${reg?'Už mám účet – prihlásiť sa':'Nemám účet – zaregistrovať sa'}</button>
    ${reg?'':'<button class="ln" id="sbZ">Zabudnuté heslo</button>'}<div class="er" id="sbE">${msg||''}</div></div>`;
    const er=t=>{el.querySelector('#sbE').textContent=t};
    const tr=e=>({'auth/invalid-credential':'Nesprávny e-mail alebo heslo.','auth/wrong-password':'Nesprávne heslo.','auth/user-not-found':'Účet s týmto e-mailom neexistuje.','auth/email-already-in-use':'Tento e-mail už má účet – prihláste sa.','auth/weak-password':'Heslo musí mať aspoň 6 znakov.','auth/popup-closed-by-user':'Prihlásenie cez Google bolo zatvorené.','auth/too-many-requests':'Príliš veľa pokusov, skúste o chvíľu.'}[e.code]||e.message);
    el.querySelector('#sbF').onsubmit=async ev=>{ev.preventDefault();const f=ev.target;er('');try{reg?await auth.createUserWithEmailAndPassword(f.e.value.trim(),f.p.value):await auth.signInWithEmailAndPassword(f.e.value.trim(),f.p.value)}catch(e){er(tr(e))}};
    el.querySelector('#sbG').onclick=async()=>{er('');try{await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider())}catch(e){if(e.code==='auth/popup-blocked')auth.signInWithRedirect(new firebase.auth.GoogleAuthProvider());else er(tr(e))}};
    el.querySelector('#sbR').onclick=()=>{el.dataset.reg=reg?'0':'1';loginUI()};
    const z=el.querySelector('#sbZ');if(z)z.onclick=async()=>{const e=el.querySelector('input[name=e]').value.trim();if(!e){er('Najprv napíšte e-mail.');return}try{await auth.sendPasswordResetEmail(e);er('Poslali sme vám e-mail na zmenu hesla.')}catch(x){er(tr(x))}};
  }
  function noAccess(t){loginUI(t);const el=document.getElementById('sbL');const b=document.createElement('button');b.className='ln';b.textContent='Odhlásiť sa';b.onclick=()=>auth.signOut();el.querySelector('.bx').appendChild(b)}

  /* ---------- údaje firmy → faktúry (ODB/EQB v aplikácii) ---------- */
  const FK=['nazov','ico','dic','email','tel','adresa','mesto','krajina','iban','bic','banka','sz','stnr'];
  function applyFirma(){const f=S.firma||{};
    if(APP==='hodiny'){const o=window.__ODB;if(!o){setTimeout(applyFirma,200);return}if(!f.nazov)return;
      const g=k=>f[k]==null?'':String(f[k]);Object.assign(o,{nazov:g('nazov'),ico:g('ico'),dic:g('dic'),email:g('email'),tel:g('tel'),iban:g('iban'),banka:g('banka'),or:g('sz'),adresa:[g('adresa'),g('mesto'),g('krajina')].filter(Boolean).join(', ')});return}const o=window.__ODB,b=window.__EQB;if(!o||!b){setTimeout(applyFirma,200);return}
    if(!f.nazov)return; // starý záznam bez údajov → ponechať pôvodné
    for(const k of ['nazov','ico','dic','email','tel','stnr'])o[k]=f[k]==null?'':String(f[k]);
    for(const k of ['adresa','mesto','krajina','iban','bic','banka','sz'])b[k]=f[k]==null?'':String(f[k])}
  window.subbyApplyFirma=applyFirma;

  /* ---------- založenie novej firmy ---------- */
  function newFirmUI(u,msg){
    loginUI();const el=document.getElementById('sbL');const bx=el.querySelector('.bx');bx.style.maxWidth='520px';
    const f=(n,l,ph,req)=>`<div><label>${l}${req?' *':''}</label><input name="${n}" ${ph?`placeholder="${ph}"`:''} ${req?'required':''}></div>`;
    bx.innerHTML=`<div class="lg">S</div><h1>Založiť firmu v SUBBY</h1><p>Prihlásený ako ${(u.email||'').replace(/</g,'&lt;')}. Vyplňte údaje firmy – použijú sa na faktúrach. Neskôr ich zmeníte v Prístupoch.</p>
    <form id="sbNF" style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">
      <div style="grid-column:1/-1"><label>Obchodné meno *</label><input name="nazov" required placeholder="napr. Elektro Novák s.r.o."></div>
      ${f('ico','IČO','',1)}${f('dic','DIČ / USt-IdNr.')}
      <div style="grid-column:1/-1"><label>Ulica a číslo</label><input name="adresa"></div>
      ${f('mesto','PSČ a mesto')}${f('krajina','Krajina','Slovensko')}
      ${f('email','E-mail firmy','',0)}${f('tel','Telefón')}
      <div style="grid-column:1/-1"><label>IBAN</label><input name="iban"></div>
      ${f('bic','BIC/SWIFT')}${f('banka','Banka')}
      <div style="grid-column:1/-1"><label style="display:flex;gap:8px;align-items:flex-start;font-weight:400"><input type="checkbox" required style="width:auto;min-height:0;margin-top:4px"> Súhlasím s podmienkami používania SUBBY a spracúvaním údajov mojej firmy.</label></div>
      <button class="pri" style="grid-column:1/-1">Založiť firmu</button></form>
    <button class="ln" onclick="subbyLogout()">Odhlásiť sa</button><div class="er" id="sbE">${msg||''}</div>`;
    bx.querySelector('[name=email]').value=u.email||'';
    bx.querySelector('#sbNF').onsubmit=async ev=>{ev.preventDefault();const fd=Object.fromEntries(new FormData(ev.target));delete fd[''];
      const btn=ev.target.querySelector('button');btn.disabled=true;btn.textContent='Zakladám…';
      try{const slug=(fd.nazov||'firma').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,24)||'firma';
        const fid=slug+'-'+Math.random().toString(36).slice(2,7);const now=new Date();const trial=new Date(now.getTime()+30*864e5).toISOString().slice(0,10);
        const firma={};for(const k of FK)firma[k]=String(fd[k]||'').trim();
        const b=fs.batch();
        b.set(fs.collection('firms').doc(fid),Object.assign(firma,{vypnute:['dopyty','banka'],owner:u.uid,plan:'trial',trialDo:trial,vytvorene:now.toISOString()}));
        b.set(fs.collection('users').doc(u.uid),{firm:fid,role:'owner',wid:u.uid,email:u.email||'',meno:u.displayName||firma.nazov,vytvorene:now.toISOString()});
        b.set(fs.collection('billing').doc(fid),{plan:'trial',status:'trial',trialEnd:firebase.firestore.Timestamp.fromDate(new Date(now.getTime()+30*864e5)),vytvorene:now.toISOString()});
        await b.commit();location.reload()}
      catch(e){btn.disabled=false;btn.textContent='Založiť firmu';bx.querySelector('#sbE').textContent='Nepodarilo sa: '+(e.message||e.code)}};
  }

  /* ---------- účet → firma a rola ---------- */
  auth.onAuthStateChanged(async u=>{
    if(!u){S.user=null;loginUI();return}
    S.user=u;
    try{
      const ref=fs.collection('users').doc(u.uid);let d=(await ref.get()).data();
      if(!d){
        const kod=(()=>{try{return localStorage.getItem('subby_pozvanka')}catch(_){return null}})();
        if(kod){ // pracovník s pozvánkou
          const p=(await fs.collection('pozvanky').doc(kod).get()).data();
          if(!p){noAccess('Pozvánka je neplatná alebo už bola použitá.');return}
          d={firm:p.firm,role:p.role||'worker',wid:p.wid||u.uid,kod,email:u.email||'',meno:p.meno||u.displayName||'',vytvorene:new Date().toISOString()};
          await ref.set(d);try{await fs.collection('pozvanky').doc(kod).update({pouzita:u.uid,pouzitaKedy:new Date().toISOString()})}catch(_){}try{localStorage.removeItem('subby_pozvanka')}catch(_){}
        }else if((u.email||'').toLowerCase()==='brano.durica@gmail.com'){
          d={firm:'equilibri',role:'owner',wid:u.uid,email:u.email,meno:u.displayName||'Branislav Ďurica',vytvorene:new Date().toISOString()};await ref.set(d);
        }else if(APP==='subby'){newFirmUI(u);return}
        else{noAccess('Tento účet ešte nemá prístup. Požiadajte firmu, pre ktorú pracujete, o pozvánku (odkaz).');return}
      }
      S.firm=d.firm;S.role=d.role;S.wid=d.wid||u.uid;S.meno=d.meno||u.displayName||'';
      try{S.firma=(await fs.collection('firms').doc(S.firm).get()).data()||{}}catch(_){S.firma={}}
      applyFirma();
      if(APP==='subby'&&!['owner','admin'].includes(S.role)){location.replace('/hodiny/');return}
      S.sup=(u.email||'').toLowerCase()==='brano.durica@gmail.com'&&u.emailVerified;
      try{fs.collection('billing').doc(S.firm).onSnapshot(s=>{S.billing=s.exists?s.data():null;billUI()},()=>{})}catch(_){}
      const el=document.getElementById('sbL');if(el)el.remove();
      resolveReady();
    }catch(e){noAccess('Chyba prístupu: '+(e.message||e.code))}
  });

  /* ---------- predplatné: stav firmy a upozornenie ---------- */
  const ms=v=>v&&typeof v.toMillis==='function'?v.toMillis():v?new Date(v).getTime():0;
  S.billState=function(){const b=S.billing,n=Date.now();
    if(!b)return {active:true,status:'legacy'};
    const st=b.status;const dni=t=>Math.ceil((ms(t)-n)/864e5);
    if(['internal','free','active'].includes(st))return {active:true,status:st,plan:b.plan};
    if(st==='trial')return ms(b.trialEnd)>n?{active:true,status:'trial',dni:dni(b.trialEnd),do:ms(b.trialEnd)}:{active:false,status:'trial_end'};
    if(st==='past_due')return ms(b.graceUntil)>n?{active:true,status:'past_due',dni:dni(b.graceUntil)}:{active:false,status:'past_due_end'};
    if(st==='canceled')return ms(b.paidUntil)>n?{active:true,status:'canceled',dni:dni(b.paidUntil)}:{active:false,status:'canceled_end'};
    return {active:false,status:st||'paused'}};
  function billUI(){const st=S.billState();let el=document.getElementById('sbBill');
    let html='';
    if(APP==='subby'){
      if(st.status==='trial')html=`<span>Vaše skúšobné obdobie – zostáva <b>${st.dni} ${st.dni===1?'deň':st.dni<5?'dni':'dní'}</b>.</span><a href="#predplatne">Vybrať predplatné</a>`;
      else if(st.status==='past_due')html=`<span>Platba za predplatné sa nepodarila. Aktualizujte platobnú metódu – inak sa o ${st.dni} ${st.dni===1?'deň':st.dni<5?'dni':'dní'} účet prepne iba na čítanie.</span><a href="#predplatne">Vyriešiť platbu</a>`;
      else if(st.status==='canceled')html=`<span>Predplatné je zrušené. Appka funguje ešte ${st.dni} ${st.dni===1?'deň':st.dni<5?'dni':'dní'}.</span><a href="#predplatne">Obnoviť predplatné</a>`;
      else if(!st.active)html=`<span><b>${st.status==='trial_end'?'Vaše skúšobné obdobie skončilo.':st.status==='paused'?'Účet je pozastavený.':'Predplatné nie je aktívne.'}</b> Všetky vaše údaje sú bezpečne uložené. Aktivujte si predplatné a pokračujte tam, kde ste skončili.</span><a href="#predplatne">Aktivovať predplatné</a>`;
    }else if(!st.active)html=`<span><b>Zápis je dočasne nedostupný.</b> Firma nemá aktívne predplatné. Tvoje údaje sú v bezpečí – ozvi sa vedeniu firmy.</span>`;
    if(!html){if(el)el.remove();return}
    if(!el){el=document.createElement('div');el.id='sbBill';document.body.prepend(el);
      const css=document.createElement('style');css.textContent='#sbBill{position:sticky;top:0;z-index:60;display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;padding:9px 14px;font:500 14px/1.4 system-ui,sans-serif;text-align:center}#sbBill a{font-weight:800;padding:6px 14px;border-radius:999px;text-decoration:none;white-space:nowrap}#sbBill.ok{background:#f1eefc;color:#2a2155}#sbBill.ok a{background:#5a31f4;color:#fff}#sbBill.bad{background:#2a1a3f;color:#fff}#sbBill.bad a{background:#fff;color:#5a31f4}';document.head.appendChild(css)}
    el.className=st.active?'ok':'bad';el.innerHTML=html;
    document.documentElement.classList.toggle('sb-ro',!st.active)}
  S.billUI=billUI;setInterval(()=>{if(S.billing)billUI()},6e5);

  /* ---------- db: rovnaké API ako v artifactoch ---------- */
  const pref=APP==='hodiny'?'w_':'';
  const dbNS={collection:n=>fs.collection('firms').doc(S.firm).collection(pref+n),raw:n=>fs.collection('firms').doc(S.firm).collection(n)};

  /* ---------- súbory (A1, faktúry) – uložené v databáze, max ~700 kB ---------- */
  const assetsNS={async upload(file){
    if(file.size>700*1024)throw new Error('Súbor je väčší ako 700 kB. Zmenšite ho (napr. odfoťte v nižšej kvalite alebo uložte PDF menšie).');
    const data=await new Promise((ok,ko)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>ko(r.error);r.readAsDataURL(file)});
    const id=Date.now().toString(36)+Math.random().toString(36).slice(2,8);
    await fs.collection('firms').doc(S.firm).collection('subory').doc(id).set({nazov:file.name,typ:file.type,velkost:file.size,data,od:S.wid,kedy:new Date().toISOString()});
    return {id,opaque_id:id,url:'/_blob/'+id};
  }};
  document.addEventListener('click',async e=>{const a=e.target.closest&&e.target.closest('a[href^="/_blob/"]');if(!a)return;e.preventDefault();
    const id=decodeURIComponent(a.getAttribute('href').slice(7));const w=window.open('','_blank');
    try{const d=(await fs.collection('firms').doc(S.firm).collection('subory').doc(id).get()).data();if(!d)throw 0;
      const b=await (await fetch(d.data)).blob();const u=URL.createObjectURL(b);if(w)w.location=u;else location.href=u}catch(_){if(w)w.close();alert('Súbor sa nenašiel.')}},true);

  /* ---------- e-mailové koncepty → otvorí poštový program ---------- */
  const mcpNS={async callTool(server,tool,args){
    if(tool==='create_draft'){const to=[].concat(args.to||[]).join(',');location.href='mailto:'+encodeURIComponent(to)+'?subject='+encodeURIComponent(args.subject||'')+'&body='+encodeURIComponent(args.body||'');return {ok:true}}
    throw new Error('Táto funkcia zatiaľ na subby.eu nie je.');
  }};
  const dlNS={async save({filename,data}){const b=data instanceof Blob?data:new Blob([data]);const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=filename;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},3000);return {status:'saved'}}};
  const userNS={id:async()=>S.wid,name:async()=>S.meno,canEdit:async()=>['owner','admin'].includes(S.role),isOwner:async()=>APP==='hodiny'?false:S.role==='owner'};

  window.claude={use:async name=>{await ready;return {db:dbNS,assets:assetsNS,mcp:mcpNS,downloads:dlNS,user:userNS}[name]||null}};
  window.subbyLogout=()=>auth.signOut().then(()=>location.replace('/'));
  /* Odhlásenie v ľavom menu (vedenie) */
  if(APP==='subby'){const addOut=()=>{const sd=document.getElementById('side');if(!sd||sd.querySelector('#sbOut'))return;
    const b=document.createElement('a');b.id='sbOut';b.href='#';b.textContent='Odhlásiť sa';
    b.style.cssText='display:block;margin:18px 12px 24px;padding:10px 12px;border-radius:10px;color:#e0352b;font-weight:600;text-decoration:none;border:1px solid #f3c7c4';
    b.onclick=e=>{e.preventDefault();window.subbyLogout()};sd.appendChild(b)};
    new MutationObserver(addOut).observe(document.documentElement,{childList:true,subtree:true});}
})();

/* ---------- Stiahnuť PDF (bez tlačového dialógu) ---------- */
(function(){
  let lib=null;
  const load=()=>lib||(lib=new Promise((ok,ko)=>{if(window.html2pdf)return ok();const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';s.onload=ok;s.onerror=()=>{lib=null;ko(new Error('Knižnica na PDF sa nenačítala'))};document.head.appendChild(s)}));
  const clean=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[\/\\:*?"<>|]+/g,'-').replace(/[^A-Za-z0-9 ._-]/g,'').replace(/\s+/g,' ').trim()||'SUBBY';
  const msg=t=>{const el=document.getElementById('toast');if(el){el.textContent=t;el.classList.add('on','show');setTimeout(()=>el.classList.remove('on','show'),3000)}};
  async function pdf(el,name,land){
    if(!el)return;await load();
    const host=document.createElement('div');host.style.cssText='position:fixed;left:-20000px;top:0';const w=document.createElement('div');w.style.cssText='background:#fff;color:#17162a;width:'+(land?1120:794)+'px;padding:0';host.appendChild(w);
    const c=el.cloneNode(true);c.querySelectorAll('button,select,.acts,.noprint,details,.warn,#tjlGen').forEach(x=>x.remove());
    c.querySelectorAll('[contenteditable]').forEach(x=>x.removeAttribute('contenteditable'));
    [c,...c.querySelectorAll('.fak,.tjpage')].forEach(x=>{x.style.zoom='1';x.style.transform='none';x.style.boxShadow='none'});
    w.appendChild(c);document.body.appendChild(host);
    try{await window.html2pdf().set({margin:land?8:10,filename:clean(name)+'.pdf',image:{type:'jpeg',quality:.96},html2canvas:{scale:2,backgroundColor:'#ffffff',useCORS:true},jsPDF:{unit:'mm',format:'a4',orientation:land?'landscape':'portrait'},pagebreak:{mode:['css','legacy'],avoid:['tr','.card']}}).from(w).save()}
    finally{host.remove()}
  }
  window.subbyPdf=pdf;
  document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('#fakPdf,#prtPdf,#prtPdf2,#tjlPdf');if(!b)return;e.preventDefault();e.stopPropagation();
    const t0=b.textContent;b.disabled=true;b.textContent='Pripravujem PDF…';
    try{
      if(b.id==='fakPdf'){const root=b.closest('#fakOv')||document;const el=root.querySelector('#printArea')||root.querySelector('.a4w')||root.querySelector('.fak');
        const tx=(el&&el.innerText)||'';const m=tx.match(/(Faktúra|Faktura|Rechnung)\s*(?:č\.|Nr\.)?\s*([^\s]+)/i);const z=/zmluv|smlouv|Vertrag/i.test(tx.slice(0,400))&&!m;
        const kj=tx.match(/^\s*Kniha jázd\s+(\S+)[\s\S]*?(\d{2}\/\d{4})/);await pdf(el,kj?('Kniha jazd '+kj[1]+' '+kj[2].replace('/','-')):m?('Faktura '+m[2]):z?'Zmluva':'Dokument',false)}
      else if(b.id==='prtPdf2'){const card=b.closest('.card');const y=((document.querySelector('#view h2')||{}).textContent||'').match(/\d{4}/);const box=document.createElement('div');box.style.cssText='padding:24px 28px;font:14px/1.55 system-ui,sans-serif';const pre=card.querySelector('#frep');box.innerHTML='<h2 style="margin:0 0 14px;font-size:20px">Übersicht Bautätigkeiten in Deutschland '+(y?y[0]:'')+'</h2>';const p2=pre.cloneNode(true);p2.style.cssText='white-space:pre-wrap;font:13px/1.55 system-ui,sans-serif;margin:0;background:none;padding:0';box.appendChild(p2);await pdf(box,'Freistellung Uebersicht '+(y?y[0]:''),false)}
      else if(b.id==='prtPdf'){const h=document.querySelector('#view h2');await pdf(document.getElementById('view'),(h?h.textContent:'Freistellung prehlad stavieb'),false)}
      else if(b.id==='tjlPdf'){const el=document.querySelector('#tjl .tjpage');const y=(document.querySelector('#tjl .tjbar b')||{}).textContent||'';await pdf(el,'Prehlad stavieb tabulka '+(y.match(/\d{4}/)||[''])[0],true)}
    }catch(err){msg('PDF sa nepodarilo vytvoriť: '+(err.message||err)+'. Skúste Vytlačiť → Uložiť ako PDF.')}
    finally{b.disabled=false;b.textContent=t0}},true);
})();
