/* SUBBY – Stiahnuť PDF pre ukážky (generuje build.py zo shim.js) */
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
