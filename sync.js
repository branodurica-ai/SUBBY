/* SUBBY ⇄ appka pracovníkov – prenos v reálnom čase, kým je SUBBY otvorené u vedenia.
   Je to tá istá logika, ktorú predtým robila hodinová úloha, len hneď pri každej zmene. */
(function(){
  const SRC=['vykazy','schvalenia','ciselnik','partie_info','nove_stavby','zmluvy'];      // w_* (pracovníci)
  const DST=['schvalenia','dovolenky','nastavenia','partie','vykazy','faktury','zmluvy','turnusy','stavby','auta','a1','naradie']; // vedenie
  const W={},D={},got=new Set();let F=null,timer=null,busy=false;
  const st=o=>JSON.stringify(o,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.keys(v).sort().reduce((a,x)=>(a[x]=v[x],a),{}):v);
  const eq=(a,b)=>st(a===undefined?null:a)===st(b===undefined?null:b);
  const now=()=>new Date().toISOString();
  const map=s=>{const m={};s.docs.forEach(d=>m[d.id]=d.data());return m};
  const sch=()=>{clearTimeout(timer);timer=setTimeout(run,1500)};

  async function start(){
    await claude.use('db');const S=window.SUBBY;if(!S||!['owner','admin'].includes(S.role))return;
    F=S.fs.collection('firms').doc(S.firm);
    SRC.forEach(n=>F.collection('w_'+n).onSnapshot(s=>{W[n]=map(s);got.add('w_'+n);sch()},()=>{}));
    DST.forEach(n=>F.collection(n).onSnapshot(s=>{D[n]=map(s);got.add(n);sch()},()=>{}));
  }
  const w=n=>F.collection('w_'+n),d=n=>F.collection(n);

  async function run(){
    if(busy){sch();return}
    if(got.size<SRC.length+DST.length)return;
    busy=true;const B=[];const put=(ref,data,merge)=>B.push([ref,data,merge]);const del=ref=>B.push([ref,null]);
    try{
      const V=W.vykazy||{};
      // 0a – rozhodnutia vedenia → pracovníkom
      for(const [id,x] of Object.entries(D.schvalenia||{})){const want={dni:x.dni||{},dovolenky:x.dovolenky||{},faktury:x.faktury||{},partia:x.partia||''};const cur=(W.schvalenia||{})[id];
        if(!cur||!eq({dni:cur.dni||{},dovolenky:cur.dovolenky||{},faktury:cur.faktury||{},partia:cur.partia||''},want))put(w('schvalenia').doc(id),want)}
      // 0b – dovolenky zadané vedením
      const dv={};for(const [id,x] of Object.entries(D.dovolenky||{}))if(x.uid)(dv[x.uid]=dv[x.uid]||{})['d-'+id]={od:x.od||'',do:x.do||'',poznamka:x.poznamka||''};
      for(const [uid,x] of Object.entries(V)){const cur=x.dovolenky||{},want={};for(const k of Object.keys(cur))if(!k.startsWith('d-'))want[k]=cur[k];Object.assign(want,dv[uid]||{});if(!eq(cur,want))put(w('vykazy').doc(uid),{dovolenky:want},true)}
      // 0c – vedúci partií
      const vd=(D.nastavenia||{}).veduci||{},ids=vd.ids||[],tel=vd.tel||{},P=Object.entries(D.partie||{}).map(([id,p])=>Object.assign({id},p)),PI=W.partie_info||{};
      if(!eq(((W.ciselnik||{}).veduci||{}).ids||[],ids))put(w('ciselnik').doc('veduci'),{ids});
      const S2=D.stavby||{};const stN=id=>(S2[id]||{}).nazov||'';
      for(const id of ids){const p=P.find(p=>p.veduci===id&&p.stavbaId),cur=PI[id];
        if(!cur){put(w('partie_info').doc(id),{meno:(V[id]||{}).meno||'',tel:tel[id]||'',stavba:p?p.stavbaId:((V[id]||{}).posledna||''),stavbaNazov:p?stNorm(p):stN((V[id]||{}).posledna),zmenene:now()});continue}
        const ch={};if(tel[id]&&cur.tel!==tel[id])ch.tel=tel[id];if(p&&p.stavbaId!==cur.stavba){ch.stavba=p.stavbaId;ch.stavbaNazov=stNorm(p)}if(Object.keys(ch).length){ch.zmenene=now();put(w('partie_info').doc(id),ch,true)}}
      function stNorm(p){return p.stavba||stN(p.stavbaId)}
      const pIds=new Set();for(const p of P)if(String(p.veduci||'').startsWith('p-')){pIds.add(p.veduci);const want={meno:p.veduciMeno||'',tel:p.veduciTel||'',stavba:p.stavbaId||'',stavbaNazov:p.stavba||''},cur=PI[p.veduci]||{};
        if(!eq({meno:cur.meno||'',tel:cur.tel||'',stavba:cur.stavba||'',stavbaNazov:cur.stavbaNazov||''},want))put(w('partie_info').doc(p.veduci),Object.assign(want,{zmenene:now()}))}
      const TU=Object.values(D.turnusy||{}).filter(x=>x&&x.ubAdresa&&(!x.do||x.do>=now().slice(0,10)));
      for(const p of P){if(!p.veduci||!PI[p.veduci])continue;
        const tu=TU.filter(x=>x.partia?x.partia===p.id:(x.stavba&&x.stavba===p.stavbaId)).sort((a,b)=>String(a.od).localeCompare(String(b.od)))[0];
        const ub=tu?{adresa:tu.ubAdresa||'',od:tu.od||'',do:tu.do||'',kontakt:tu.ubKontakt||'',pozn:tu.ubPozn||'',zmenene:tu.ubZmenene||''}:(p.ubAdresa||p.ubOd)?{adresa:p.ubAdresa||'',od:p.ubOd||'',do:p.ubDo||'',kontakt:p.ubKontakt||'',pozn:p.ubPozn||'',zmenene:p.ubZmenene||''}:null;if(!eq(PI[p.veduci].ub||null,ub))put(w('partie_info').doc(p.veduci),{ub},true)}
      for(const id of Object.keys(PI))if(!ids.includes(id)&&!pIds.has(id))del(w('partie_info').doc(id));
      // 1 – hodiny pracovníkov → vedenie
      for(const [id,x] of Object.entries(V)){const want={};for(const k of ['meno','sadzba','dni','dovolenky','fakturovane','zmenene','podnety','jazdy'])if(x[k]!==undefined)want[k]=x[k];if(x.udaje&&x.udaje.tel)want.tel=String(x.udaje.tel);
        const cur=(D.vykazy||{})[id];if(!cur||Object.keys(want).some(k=>!eq(cur[k],want[k])))put(d('vykazy').doc(id),want)}
      // 2 – faktúry pracovníkov
      const FK=D.faktury||{};const seen=new Set();
      for(const [uid,x] of Object.entries(V))for(const [fid,f] of Object.entries(x.faktury||{})){const did='w-'+uid+'-'+fid;seen.add(did);const dod=f.dodavatel||{};
        const want={cislo:f.cislo||'',datum:f.datum||'',splatnost:f.splatnost||'',suma:f.suma||0,hodiny:f.hodiny||0,
          poznamka:(dod.cinnost||'Práca')+' · obdobie '+(f.od||'')+' – '+(f.do||'')+' · '+(f.hodiny||0)+' h'+(f.poznamka?' · '+f.poznamka:''),
          doklad:{cislo:f.cislo,datum:f.datum,od:f.od,do:f.do,splatnost:f.splatnost,hodiny:f.hodiny,sadzba:f.sadzba,suma:f.suma,poznamka:f.poznamka||'',polozky:f.polozky||[],dodavatel:dod}};
        const cur=FK[did];
        if(!cur)put(d('faktury').doc(did),Object.assign({typ:'prijatá',partner:dod.obchodneMeno||x.meno||'',pracovnik:x.meno||'',kategoria:'Pracovníci',stavba:(f.stavby||[])[0]||'',zdroj:'vykaz',uhradene:false,pridane:now().slice(0,16)},want));
        else if(Object.keys(want).some(k=>!eq(cur[k],want[k])))put(d('faktury').doc(did),want,true)}
      for(const [did,f] of Object.entries(FK))if(did.startsWith('w-')&&f.zdroj==='vykaz'&&!seen.has(did)&&!f.uhradene)del(d('faktury').doc(did));
      // 3 – zmluvy
      for(const [zid,z] of Object.entries(W.zmluvy||{})){const pod=((V[z.uid]||{}).podpisy||{})[zid];const want={typ:'Zmluva s pracovníkom',nazov:'Smlouva o obchodní spolupráci '+String(z.od||'').slice(0,4)+' – '+(z.meno||''),strana:z.meno||'',od:z.od||'',do:z.do||'',stav:pod?'Podpísaná':'Čaká na podpis',podpis:pod?String(pod.cas||'').slice(0,10):'',suma:(z.sadzba||'')+' €/h',poznamka:'Elektronicky vo Výkaze hodín'+(pod?', otisk '+String(pod.hash||'').slice(0,12):''),zdroj:'vykaz'};
        const cur=(D.zmluvy||{})['w-'+zid];if(!cur)put(d('zmluvy').doc('w-'+zid),want);else if(['stav','podpis','od','do'].some(k=>cur[k]!==want[k]))put(d('zmluvy').doc('w-'+zid),{stav:want.stav,podpis:want.podpis,od:want.od,do:want.do},true)}
      // 4 – nahlásené turnusy
      for(const x of Object.values(V))for(const [hid,h] of Object.entries(x.hlasenia||{}))if(!(D.turnusy||{})['h-'+hid])put(d('turnusy').doc('h-'+hid),{stavba:h.stavba||'',od:h.od||'',do:h.do||'',sadzba:0,phm:0,ubytovanie:0,ine:0,rucne:[],ludia:h.ludia||[],auto:h.auto||'',spz:h.spz||'',poznamka:h.poznamka||'',nahlasil:x.meno||'',zdroj:'vykaz'});
      // 4b – nové stavby od vedúcich
      for(const [sid,s] of Object.entries(W.nove_stavby||{})){if(!S2[sid])put(d('stavby').doc(sid),{nazov:s.nazov||'',klient:s.klient||'',adresa:s.adresa||'',krajina:'DE',od:s.od||'',do:'',stav:'Prebieha',partie:'',poznamka:(s.poznamka?s.poznamka+' · ':'')+'Pridal vedúci partie '+(s.pridal||''),pridal:s.pridal||'',pridane:s.pridane||now(),zdroj:'partak'});else del(w('nove_stavby').doc(sid))}
      // 4c – servis nahlásený vedúcim → termín pri aute
      {const AT2={};for(const x of Object.values(V))for(const [hid,s] of Object.entries(x.servisy||{})){const a=(D.auta||{})[s.auto];if(!a)continue;
        const T=AT2[s.auto]||(AT2[s.auto]=(a.terminy||[]).slice());if(T.some(q=>q&&q.hid===hid))continue;
        T.push({typ:s.typ||'Servis',datum:s.datum||now().slice(0,10),cas:'',miesto:'',poznamka:'Nahlásil '+(x.meno||'vedúci')+': '+(s.popis||'')+(s.km?' · '+s.km+' km':'')+(s.stoji?' · AUTO STOJÍ':''),hotovo:false,hid,nahlasil:x.meno||'',stoji:!!s.stoji,vytvorene:s.vytvorene||now(),zdroj:'vykaz'});AT2[s.auto]._new=true}
       for(const [aid,T] of Object.entries(AT2))if(T._new)put(d('auta').doc(aid),{terminy:T.slice()},true)}
      // 4d – servis náradia nahlásený vedúcim
      // 4d0 – náradie, ktoré zapísal vedúci, a hlásenia bez vybraného náradia → nové náradie partie
      {const pOf=uid=>{const e=Object.entries(D.partie||{}).find(([,p])=>p&&p.veduci===uid);return e?e[0]:''};
       for(const [uid,x] of Object.entries(V)){
        for(const [nid,n] of Object.entries(x.naradieNove||{})){const id='w-'+nid;if((D.naradie||{})[id]||!n||!n.nazov)continue;
          const doc={nazov:String(n.nazov).slice(0,120),cislo:n.cislo||'',partia:pOf(uid),stav:'V poriadku',poznamka:'Zapísal vedúci '+(x.meno||'')+(n.pozn?' · '+n.pozn:''),pridal:x.meno||'',pridane:n.vytvorene||now(),zdroj:'vykaz',terminy:[]};
          put(d('naradie').doc(id),doc);(D.naradie=D.naradie||{})[id]=doc}
        for(const [hid,s] of Object.entries(x.servisyN||{})){if(!s||(s.nar&&(D.naradie||{})[s.nar]))continue;const id='w-'+hid;
          if(!(D.naradie||{})[id]){const doc={nazov:String(s.nazov||'Náradie (nešpecifikované)').slice(0,120),cislo:'',partia:pOf(uid),stav:s.typ==='Stratené / ukradnuté'?'Stratené':s.stoji?'Poškodené':'V poriadku',poznamka:'Nahlásil vedúci '+(x.meno||'')+' – nebolo v zozname náradia',pridal:x.meno||'',pridane:s.vytvorene||now(),zdroj:'vykaz',terminy:[]};
            put(d('naradie').doc(id),doc);(D.naradie=D.naradie||{})[id]=doc}
          s.nar=id}}}
      {const NT={};for(const x of Object.values(V))for(const [hid,s] of Object.entries(x.servisyN||{})){const a=(D.naradie||{})[s.nar];if(!a)continue;
        const T=NT[s.nar]||(NT[s.nar]=(a.terminy||[]).slice());if(T.some(q=>q&&q.hid===hid))continue;
        T.push({typ:s.typ||'Servis',datum:s.datum||now().slice(0,10),poznamka:'Nahlásil '+(x.meno||'vedúci')+': '+(s.popis||'')+(s.stoji?' · NEDÁ SA POUŽÍVAŤ':''),hotovo:false,hid,nahlasil:x.meno||'',stoji:!!s.stoji,vytvorene:s.vytvorene||now(),zdroj:'vykaz'});NT[s.nar]._new=true}
       for(const [nid,T] of Object.entries(NT))if(T._new)put(d('naradie').doc(nid),{terminy:T.slice()},true)}
      // 5 – km áut
      const km={};for(const x of Object.values(V))for(const e of Object.values(x.dni||{}))if(e.auto&&+e.km>0){const c=km[e.auto];if(!c||e.datum>c.kmDatum||(e.datum===c.kmDatum&&+e.km>c.km))km[e.auto]={km:+e.km,kmDatum:e.datum,kmZapisal:x.meno||''}}
      for(const x of Object.values(V))for(const j of Object.values(x.jazdy||{}))if(j.auto&&+j.kmDo>0){const c=km[j.auto];if(!c||j.datum>c.kmDatum||(j.datum===c.kmDatum&&+j.kmDo>c.km))km[j.auto]={km:+j.kmDo,kmDatum:j.datum,kmZapisal:x.meno||''}}
      for(const [aid,k] of Object.entries(km)){const a=(D.auta||{})[aid];if(a&&(!a.km||+a.km<k.km||String(a.kmDatum||'')<k.kmDatum))put(d('auta').doc(aid),k,true)}
      // 5b – A1 a potvrdenia
      for(const [uid,x] of Object.entries(V))for(const [k,a] of Object.entries(x.a1||{})){const did='w-'+uid+'-'+k,cur=(D.a1||{})[did];
        const sub=a.subor&&a.subor.id?{id:a.subor.id,nazov:a.subor.nazov||'',zdrojId:a.subor.id}:null;
        if(!cur)put(d('a1').doc(did),Object.assign({meno:x.meno||'',druh:a.druh||'A1',krajina:a.krajina||'',od:a.od||'',do:a.do||'',pridane:a.zadane||now(),zdroj:'vykaz'},sub?{subor:sub}:{}));
        else{const ch={};for(const f of ['druh','od','do','krajina'])if(cur[f]!==a[f])ch[f]=a[f]||'';if(sub&&(!cur.subor||cur.subor.zdrojId!==sub.id))ch.subor=sub;if(Object.keys(ch).length)put(d('a1').doc(did),ch,true)}}
      // 6 – zoznamy pre pracovníkov
      const L={stavby:Object.entries(S2).filter(([,s])=>s.stav!=='Ukončená').map(([id,s])=>({id,nazov:s.nazov||''})).sort((a,b)=>a.nazov.localeCompare(b.nazov)),
        auta:Object.entries(D.auta||{}).map(([id,a])=>({id,spz:a.spz||'',model:a.model||'',km:+a.km||0,sv:(a.terminy||[]).filter(q=>q&&q.hid&&q.hotovo).map(q=>q.hid)})),
        naradie:Object.entries(D.naradie||{}).map(([id,a])=>({id,nazov:a.nazov||'',cislo:a.cislo||'',partia:a.partia||'',veduci:((D.partie||{})[a.partia]||{}).veduci||'',stav:a.stav||'V poriadku',sv:(a.terminy||[]).filter(q=>q&&q.hid&&q.hotovo).map(q=>q.hid)})).sort((a,b)=>a.nazov.localeCompare(b.nazov)),
        ludia:Object.entries(V).filter(([,x])=>x.meno).map(([id,x])=>({id,meno:x.meno})).sort((a,b)=>a.meno.localeCompare(b.meno))};
      for(const [k,z] of Object.entries(L))if(!eq(((W.ciselnik||{})[k]||{}).zoznam,z))put(w('ciselnik').doc(k),{zoznam:z});
      // zápis po dávkach
      for(let i=0;i<B.length;i+=400){const b=window.SUBBY.fs.batch();for(const [ref,data,merge] of B.slice(i,i+400))data===null?b.delete(ref):merge?b.update(ref,data):b.set(ref,data);await b.commit()}
      if(B.length)console.log('[SUBBY sync] zapísané:',B.length);
    }catch(e){console.warn('[SUBBY sync]',e)}finally{busy=false}
  }
  window.SUBBYsync={run,start};
  start();
})();
