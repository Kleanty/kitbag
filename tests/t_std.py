# Arayüz ölçümü: dokunma alanı (>=48px, Material/Android), yazı kontrastı (>=4.5:1; büyük yazı 3:1),
# giriş kutusu ve ikincil düğme kenarı (>=3:1, WCAG 1.4.11)
from run import *
import sys, json
JS = r"""()=>{
 const cv=document.createElement('canvas');cv.width=cv.height=1;const g=cv.getContext('2d',{willReadFrequently:true});
 const rgba=c=>{g.clearRect(0,0,1,1);g.fillStyle=c;g.fillRect(0,0,1,1);const d=g.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]/255]};
 const over=(t,b)=>[0,1,2].map(i=>t[i]*t[3]+b[i]*(1-t[3])).concat(1);
 const bgOf=el=>{const st=[];for(let e=el;e;e=e.parentElement){const s=getComputedStyle(e);if(s.backgroundImage.includes('gradient'))return null;const c=rgba(s.backgroundColor);if(c[3]>0){st.push(c);if(c[3]==1)break}}
   let b=[255,255,255,1];for(let i=st.length-1;i>=0;i--)b=over(st[i],b);return b};
 const lum=c=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])};
 const cr=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
 const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!='hidden'&&s.opacity!='0'};
 const small=[],contrast=[],border=[];
 for(const e of document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,label.drop,label.start,label.check')){
  if(!vis(e)||e.closest('.preview,.noi18n.toast'))continue; if(e.matches('input[type=checkbox]')&&e.closest('label'))continue;
  const r=e.getBoundingClientRect(); if(Math.min(r.width,r.height)<47.5)small.push((e.className||e.tagName)+' '+Math.round(r.width)+'x'+Math.round(r.height));
  if(e.matches('input:not([type=range]):not([type=checkbox]):not([type=file]),select,textarea,button.sec')){const s=getComputedStyle(e),bg=bgOf(e.parentElement);if(bg){const b=rgba(s.borderTopColor),own=rgba(s.backgroundColor);
    const best=Math.max(parseFloat(s.borderTopWidth)?cr(over(b,bg),bg):1,own[3]?cr(over(own,bg),bg):1); if(best<3)border.push((e.className||e.tagName)+' '+best.toFixed(2))}}}
 const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
 while(n=w.nextNode()){const e=n.parentElement;if(!n.data.trim()||!vis(e)||e.closest('option,select,button:disabled,script,.preview'))continue;const bg=bgOf(e);if(!bg)continue;
  const s=getComputedStyle(e),fg=over(rgba(s.color),bg),px=parseFloat(s.fontSize),big=px>=24||(px>=18.66&&+s.fontWeight>=700),v=cr(fg,bg);if(v<(big?3:4.5))contrast.push(n.data.trim().slice(0,25)+' '+v.toFixed(2))}
 return {small,contrast,border}}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); total={}
        for theme in ['light','dark']:
            pg=await b.new_page(locale='tr-TR',viewport={'width':360,'height':780},color_scheme=theme)
            B='http://127.0.0.1:8765/index.html'; await pg.goto(B)
            ids=await pg.evaluate("()=>TOOLS.map(t=>t.id)")
            for h in ['#/','#/kategoriler','#/favoriler','#/gecmis','#/ayarlar','#/dosya','#/k/pdf']+['#/a/'+i for i in ids]:
                await pg.goto(B+h); await asyncio.sleep(0.12); r=await pg.evaluate(JS)
                for k,v in r.items():
                    for x in v:
                        key=(k,theme,x.rsplit(' ',1)[0]); total.setdefault(key,[x,h,0]); total[key][2]+=1
            await pg.close()
        for k in ['small','contrast','border']:
            items=[v for kk,v in total.items() if kk[0]==k]
            print(k, len(items), 'farklı öğe,', sum(v[2] for v in items), 'kez')
            for v in sorted(items,key=lambda v:-v[2])[:int(sys.argv[1]) if len(sys.argv)>1 else 12]: print('    ',v)
        await b.close()
asyncio.run(main())
