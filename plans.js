/* SUBBY – balíky predplatného (jediný zdroj pravdy pre web aj appku).
   Ceny sú bez DPH. Ročná platba = 12 × mesačná cena − ZLAVA.
   s: 1 = funguje dnes, 0 = pripravujeme (zákazníkom sa zobrazí ako „Čoskoro“). */
(function(){
  const PLANS=[
    {id:'starter',nazov:'Starter',cena:19.90,limit:5,popis:'Pre živnostníkov a malé montážne firmy.',dovod:'Hodiny, faktúry, stavby a autá na jednom mieste'},
    {id:'business',nazov:'Business',cena:39.90,limit:20,popis:'Pre rastúce stavebné, elektrikárske a montážne firmy.',odporucany:true,dovod:'Schvaľovanie hodín, partie, ubytovanie a A1'},
    {id:'professional',nazov:'Professional',cena:79.90,limit:50,popis:'Pre etablované spoločnosti s viacerými partiami.',dovod:'AI asistent, viac administrátorov a ziskovosť zákaziek'},
    {id:'enterprise',nazov:'Enterprise',cena:149.90,limit:150,popis:'Pre veľké spoločnosti.',dovod:'Až 150 pracovníkov a osobná podpora'}
  ];
  const ZLAVA=0.11;const ZL=Math.round(ZLAVA*100)+' %';
  const rocne=p=>Math.round(p.cena*12*(1-ZLAVA)*100)/100;
  // Funkcie: [názov, od ktorého balíka, s]
  const F=[
    ['Evidencia pracovníkov','starter',1],
    ['Evidencia pracovných hodín a dochádzka','starter',1],
    ['Vystavené a prijaté faktúry','starter',1],
    ['Evidencia výdavkov','starter',1],
    ['Zákazky a stavby','starter',1],
    ['Firemné vozidlá a kniha jázd','starter',1],
    ['Základná evidencia náradia','starter',1],
    ['Základné finančné prehľady','starter',1],
    ['Zákaznícka podpora','starter',1],
    ['Schvaľovanie pracovných hodín','business',1],
    ['Pracovné partie','business',1],
    ['Evidencia ubytovania','business',1],
    ['Dokumenty pracovníkov (A1, zmluvy)','business',1],
    ['Upozornenia na končiace dokumenty (A1, STK, EK, revízie)','business',1],
    ['Export do PDF','business',1],
    ['Zisk podľa stavieb a turnusov','business',1],
    ['Export do Excelu','business',0],
    ['Pokročilá evidencia náradia, QR kódy','business',0],
    ['Inventúra majetku a história odovzdávania náradia','business',0],
    ['AI asistent – 300 otázok mesačne, odpovede z údajov firmy, upomienky a e-maily','professional',0,1],
    ['AI číta e-maily – dopyty a životopisy sa zapíšu samy','professional',0],
    ['Viacero administrátorov','professional',1],
    ['Detailná analýza nákladov a ziskovosti zákaziek','professional',1],
    ['Prioritná zákaznícka podpora','professional',1],
    ['Pokročilé oprávnenia používateľov','professional',0],
    ['Pokročilé štatistiky a reporty','professional',0],
    ['Viac spoločností v jednom účte','enterprise',0],
    ['Integrácie a individuálne reporty','enterprise',0],
    ['Osobná zákaznícka podpora','enterprise',1]
  ];
  const ORD=['starter','business','professional','enterprise'];
  const ma=(plan,od)=>ORD.indexOf(plan)>=ORD.indexOf(od);
  const eur=n=>Number(n).toLocaleString('sk-SK',{minimumFractionDigits:2,maximumFractionDigits:2})+' €';
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  /* Vykreslí cenník. o.cta(planId,interval) → {href|data} ; o.theme 'dark'|'light' */
  function render(el,o){o=o||{};let iv=o.interval||'mesacne';
    const dark=o.theme==='dark';
    const C=dark?{bg:'#1b1640',card:'#201a4a',tx:'#fff',mut:'#b9b2e6',ln:'rgba(255,255,255,.12)',acc:'#7c5cff'}:{bg:'#fff',card:'#fff',tx:'#17162a',mut:'#6e6c85',ln:'#e6e3f3',acc:'#5a31f4'};
    function card(p){const r=rocne(p),m=iv==='rocne'?r/12:p.cena,us=Math.round((p.cena*12-r)*100)/100;
      const fs=F.filter(f=>f[1]===p.id&&(!o.compact||f[2]||f[3])).slice(0,o.compact?5:99);
      const prev=ORD[ORD.indexOf(p.id)-1];
      return `<div class="spc${p.odporucany?' spc-r':''}">${p.odporucany?'<div class="spc-b">Odporúčaný</div>':''}
      <h3>${esc(p.nazov)}</h3><p class="spc-d">${esc(p.popis)}</p>
      <div class="spc-p"><b>${eur(m)}</b><span>/ mesiac</span></div>
      <div class="spc-y">${iv==='rocne'?`Ročne ${eur(r)} · ušetríte ${eur(us)}`:`alebo ${eur(r)} ročne (−${ZL})`}</div>
      <div class="spc-l">${o.compact?`<span class="spc-lb">${p.limit}</span> aktívnych pracovníkov`:`do <b>${p.limit}</b> aktívnych pracovníkov`}</div>${o.compact&&p.dovod?`<div class="spc-why">${esc(p.dovod)}</div>`:''}
      <ul>${prev?`<li class="ok">Všetko z balíka ${esc(PLANS[ORD.indexOf(prev)].nazov)}</li>`:''}${fs.map(f=>`<li class="${f[2]?'ok':'soon'}">${esc(f[0])}${f[2]?'':' <em>čoskoro</em>'}</li>`).join('')}</ul>
      ${o.cta?o.cta(p,iv):''}</div>`}
    function table(){return `<div class="spt-w"><table class="spt"><thead><tr><th>Funkcia</th>${PLANS.map(p=>`<th>${esc(p.nazov)}</th>`).join('')}</tr></thead><tbody>
      <tr><td>Aktívni pracovníci</td>${PLANS.map(p=>`<td>do ${p.limit}</td>`).join('')}</tr>
      <tr><td>Mesačne (bez DPH)</td>${PLANS.map(p=>`<td>${eur(p.cena)}</td>`).join('')}</tr>
      <tr><td>Ročne (bez DPH, −${ZL})</td>${PLANS.map(p=>`<td>${eur(rocne(p))}</td>`).join('')}</tr>
      ${F.map(f=>`<tr><td>${esc(f[0])}${f[2]?'':' <em>čoskoro</em>'}</td>${PLANS.map(p=>`<td>${ma(p.id,f[1])?(f[2]?'<span class="y">✓</span>':'<span class="s">čoskoro</span>'):'<span class="n">–</span>'}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>`}
    function draw(){el.innerHTML=`<style>
      .spw{color:${C.tx}}.spt-tg{display:inline-flex;background:${dark?'rgba(255,255,255,.08)':'#f1eefc'};border-radius:999px;padding:4px;margin:0 auto 22px}
      .spt-tg button{border:0;background:none;color:${C.tx};font:inherit;font-weight:700;padding:9px 18px;border-radius:999px;cursor:pointer;min-height:0}
      .spt-tg button[aria-pressed=true]{background:${C.acc};color:#fff}.spt-tg em{font-style:normal;font-size:12px;opacity:.85}
      .spg{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:18px;align-items:stretch;padding-top:8px}
      .spc{position:relative;background:${C.card};border:2px solid ${dark?'rgba(124,92,255,.35)':'#5a31f4'};border-radius:20px;padding:24px 22px;display:flex;flex-direction:column;box-shadow:0 4px 16px rgba(90,49,244,.12);text-align:left}
      .spc-r{border-color:${C.acc};box-shadow:0 18px 50px rgba(124,92,255,.35);transform:translateY(-4px)}
      .spc-b{position:absolute;top:-12px;left:50%;transform:translateX(-50%);background:${C.acc};color:#fff;font-size:12px;font-weight:800;padding:4px 12px;border-radius:999px;white-space:nowrap}
      .spc h3{margin:0;font-size:22px}.spc-d{color:${C.mut};margin:6px 0 14px;font-size:14px;min-height:40px}
      .spc-p{white-space:nowrap}.spc-p b{font-size:30px}.spc-p span{color:${C.mut};margin-left:4px}.spc-y{color:${C.mut};font-size:13px;margin:2px 0 10px}
      .spc-lb{font-size:26px;font-weight:800;color:${C.acc};margin-right:4px;vertical-align:-2px}.spc-why{font-weight:700;font-size:14.5px;margin:-2px 0 12px;color:${C.tx}}.sp-trial{text-align:center;color:${C.mut};font-size:14.5px;max-width:720px;margin:-8px auto 22px}.sp-soon{margin-top:18px;text-align:center;color:${C.mut};font-size:13.5px}.sp-det{margin-top:22px}.sp-det>summary{cursor:pointer;text-align:center;font-weight:700;color:${C.acc};list-style:none;padding:10px}.sp-det>summary::-webkit-details-marker{display:none}.sp-det .spt-w{margin-top:10px}.spc-l{font-size:14px;padding:8px 0;border-top:1px solid ${C.ln};border-bottom:1px solid ${C.ln};margin-bottom:12px}
      .spc ul{list-style:none;padding:0;margin:0 0 18px;flex:1;font-size:14px}.spc li{padding:4px 0 4px 24px;position:relative}
      .spc li.ok:before{content:"✓";position:absolute;left:0;color:${C.acc};font-weight:800}.spc li.soon{color:${C.mut}}.spc li.soon:before{content:"○";position:absolute;left:0}
      .spc em,.spt em{font-style:normal;font-size:11px;background:${dark?'rgba(255,255,255,.1)':'#f1eefc'};color:${C.mut};padding:1px 6px;border-radius:6px}
      .spc .btn,.spc button.spcta{display:flex;align-items:center;justify-content:center;width:100%;min-height:46px;border-radius:14px;font-weight:800;text-decoration:none;border:0;cursor:pointer;font:inherit;font-weight:800;background:${C.acc};color:#fff}
      .spc:not(.spc-r) .btn,.spc:not(.spc-r) button.spcta{background:${dark?'rgba(255,255,255,.08)':'#f1eefc'};color:${dark?'#fff':C.acc}}
      .spt-w{overflow-x:auto;margin-top:34px;border:2px solid ${dark?'rgba(124,92,255,.35)':'#5a31f4'};border-radius:18px}
      .spt{width:100%;border-collapse:collapse;font-size:14px;min-width:640px}.spt th,.spt td{padding:10px 12px;border-bottom:1px solid ${C.ln};text-align:center}
      .spt th:first-child,.spt td:first-child{text-align:left}.spt thead th{background:${dark?'rgba(124,92,255,.15)':'#f6f4ff'}}
      .spt .y{color:${C.acc};font-weight:800}.spt .n{color:${C.mut}}.spt .s{color:${C.mut};font-size:12px}
      .sp-ent{text-align:center;margin-top:22px;color:${C.mut}}.sp-ent a{color:${C.acc};font-weight:700}
      </style><div class="spw"><div style="text-align:center"><div class="spt-tg" role="group" aria-label="Spôsob platby"><button type="button" data-iv="mesacne" aria-pressed="${iv==='mesacne'}">Mesačne</button><button type="button" data-iv="rocne" aria-pressed="${iv==='rocne'}">Ročne <em>−${ZL}</em></button></div></div>
      ${o.trialNote?`<p class="sp-trial">${o.trialNote}</p>`:''}<div class="spg">${PLANS.map(card).join('')}</div>
      <div class="sp-ent">Viac ako 150 pracovníkov? <a href="mailto:info@subby.eu?subject=SUBBY%20pre%20viac%20ako%20150%20pracovn%C3%ADkov">Kontaktujte nás</a> – pripravíme individuálnu ponuku. Všetky ceny sú bez DPH.</div>
      ${o.compact?`<p class="sp-soon"><b>Pripravujeme:</b> ${F.filter(f=>!f[2]).map(f=>esc(f[0])).join(' · ')}</p>`:''}
      ${o.table===false?'':o.compact?`<details class="sp-det"><summary>Zobraziť porovnanie všetkých funkcií ▾</summary>${table()}</details>`:table()}</div>`;
      el.querySelectorAll('[data-iv]').forEach(b=>b.onclick=()=>{iv=b.dataset.iv;draw()})}
    draw()}
  const API={PLANS,F,ORD,ZLAVA,rocne,eur,render,ma,byId:id=>PLANS.find(p=>p.id===id)};
  if(typeof window!=='undefined')window.SUBBY_PLANS=API;
  if(typeof module!=='undefined'&&module.exports)module.exports=API;
})();
