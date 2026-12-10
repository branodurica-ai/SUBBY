#!/usr/bin/env python3
"""Zostaví subby.eu z pôvodných artifactov: /app (vedenie) a /hodiny (pracovníci)."""
import re,sys,os
D=os.path.dirname(os.path.abspath(__file__))
V='10.12.2'
FB=''.join(f'<script src="https://www.gstatic.com/firebasejs/{V}/firebase-{m}-compat.js"></script>' for m in ['app','auth','firestore'])
def head(app,extra=''):
  return f'{FB}<script src="/shim.js" data-app="{app}"></script>{extra}'
def R(s,a,b,n=1):
  c=s.count(a)
  if c!=n: sys.exit(f'BUILD: "{a[:70]}" nájdené {c}x (čakal som {n})')
  return s.replace(a,b)

# ---- SUBBY (vedenie) ----
s=open(sys.argv[1]).read()
s=R(s,'<head>','<head>'+head('subby','<link rel="manifest" href="/app/manifest.json"><meta name="theme-color" content="#5a31f4">'))
s=R(s,"['prehlad','dopyty','partie','doma','auta','naradie','uchadzaci','hlasenia','stavby','hodiny','dovolenky','turnusy','zmluvy','a1','vysle','dosle','partneri','ludia','financie','banka','freistellung','historia']",
      "['prehlad','dopyty','partie','doma','auta','naradie','uchadzaci','hlasenia','stavby','hodiny','dovolenky','turnusy','zmluvy','a1','vysle','dosle','partneri','ludia','financie','banka','freistellung','historia','pristupy','predplatne','superadmin']")
s=R(s,"r==='historia'?vHistoria():","r==='historia'?vHistoria():r==='pristupy'?vPristupy():r==='predplatne'?vPredplatne():r==='superadmin'?vSuper():")
s=R(s,"['Systém',[['historia','História a záloha']]]","['Systém',[['pristupy','Prístupy a firma'],['predplatne','Predplatné a platby'],['historia','História a záloha'],['superadmin','Super Admin']]]")
s=R(s,"historia:'","pristupy:'<circle cx=\"9\" cy=\"8\" r=\"3.5\"/><path d=\"M2.5 20a6.5 6.5 0 0 1 13 0\"/><path d=\"M17 8h5M19.5 5.5v5\"/>',predplatne:'<rect x=\"2.5\" y=\"5.5\" width=\"19\" height=\"13\" rx=\"2.5\"/><path d=\"M2.5 10h19M6.5 14.5h4\"/>',superadmin:'<path d=\"M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z\"/><path d=\"M9 12l2 2 4-4\"/>',historia:'")
s=R(s,"const ODB={nazov:'Equlibri Invest s.r.o.',ico:'19998830',dic:'CZ19998830',email:'info@equilibri-tech.cz',tel:'+420 770 434 022'};","const ODB={nazov:'Equlibri Invest s.r.o.',ico:'19998830',dic:'CZ19998830',email:'info@equilibri-tech.cz',tel:'+420 770 434 022',stnr:'214/624/08967'};window.__ODB=ODB;")
s=R(s,"sz:'C 395321, Městský soud v Praze'};","sz:'C 395321, Městský soud v Praze'};window.__EQB=EQB;")
s=R(s,"return {firma:'Equlibri Invest s.r.o',stnr:'214/624/08967',rows}}","return {firma:ODB.nazov,stnr:ODB.stnr,rows}}")
s=R(s,"Baustellenübersicht ${fy} – Equlibri Invest s.r.o","Baustellenübersicht ${fy} – ${ODB.nazov}")
s=R(s,'<small id="sbFirma">Equlibri Invest s.r.o</small>','<small id="sbFirma">${esc((window.SUBBY&&SUBBY.firma&&SUBBY.firma.nazov)||"")}</small>')
s=R(s,"const GROUPS=[['Partneri'","const GROUPS_ALL=[['Partneri'")
s=R(s,"const lastTab={};","Object.defineProperty(window,'GROUPS',{configurable:true,get(){const v=(window.SUBBY&&SUBBY.firma&&SUBBY.firma.vypnute)||[];const su=!!(window.SUBBY&&SUBBY.sup),ow=!!(window.SUBBY&&(SUBBY.role==='owner'||SUBBY.sup));return GROUPS_ALL.map(([g,L])=>[g,L.filter(x=>!v.includes(x[0])&&(x[0]!=='superadmin'||su)&&(x[0]!=='predplatne'||ow))]).filter(([g,L])=>L.length)}});\nconst lastTab={};")
s=R(s,'</body>','<script src="/plans.js"></script><script src="/pristupy.js"></script><script src="/billing.js"></script><script src="/sync.js"></script></body>')
import re as _re2
s=_re2.sub(r"const ODB=\{[^}]*\}","const ODB={nazov:'',ico:'',dic:'',email:'',tel:'',stnr:''}",s,count=1)
s=_re2.sub(r"const EQB=\{[^}]*\}","const EQB={iban:'',bic:'',banka:'',adresa:'',mesto:'',krajina:'',sz:''}",s,count=1)
os.makedirs(D+'/app',exist_ok=True);open(D+'/app/index.html','w').write(s)
# --- ukážka pre majiteľa firmy (vymyslené údaje, nič sa neukladá) ---
_a=_re2.sub(r'<script src="https://www.gstatic.com[^"]*"></script>','',s)
for _f in ['shim.js','pristupy.js','billing.js','sync.js']:_a=_a.replace('<script src="/'+_f+'"></script>','').replace('<script src="/'+_f+'" data-app="subby"></script>','')
_a=_re2.sub(r'<script src="/shim.js"[^>]*></script>','',_a)
_a=_a.replace('<head>','<head><meta name="robots" content="noindex">'+open('demo_app_fake.js.html').read(),1)
_P=open('shim.js').read();open('pdf.js','w').write('/* SUBBY – Stiahnuť PDF pre ukážky (generuje build.py zo shim.js) */\n'+_P[_P.index('/* ---------- Stiahnuť PDF'):])
_a=_a.replace('</body>','<script src="/pdf.js"></script></body>',1)
open(D+'/app/demo.html','w').write(_a)

# ---- Výkaz hodín (pracovníci) ----
w=open(sys.argv[2]).read()
w=R(w,'<head>','<head>'+head('hodiny','<script src="/qr.js"></script><link rel="manifest" href="/hodiny/manifest.json"><meta name="theme-color" content="#5a31f4"><meta name="apple-mobile-web-app-capable" content="yes"><link rel="apple-touch-icon" href="/icon-192.png">'))
w=R(w,"iban:'',banka:''};","iban:'',banka:''};window.__ODB=ODB;")
w=R(w,'</body>','<div style="text-align:center;margin:24px 0 40px"><button onclick="subbyLogout()" style="background:none;border:0;color:#6e6c85;font:600 14px system-ui;cursor:pointer">Odhlásiť sa</button></div><script>if("serviceWorker" in navigator)navigator.serviceWorker.register("/sw.js").catch(()=>{})</script></body>')
os.makedirs(D+'/hodiny',exist_ok=True);open(D+'/hodiny/index.html','w').write(w)
print('OK')

# --- ukážka appky Freelancer bez prihlásenia (údaje len v pamäti prehliadača) ---
import re as _re
_t=open('hodiny/index.html').read()
_t=_re.sub(r'<script src="https://www.gstatic.com[^"]*"></script>','',_t).replace('<script src="/shim.js"></script>','')
_t=_t.replace('<head>','<head><meta name="robots" content="noindex">'+open('demo_fake.js.html').read(),1)
_t=_t.replace('</body>','<script src="/pdf.js"></script></body>',1)
open('hodiny/demo.html','w').write(_t)
