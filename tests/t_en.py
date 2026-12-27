# İngilizce arayüzde bütün araç sayfalarını gezer; çevrilmeden kalan Türkçe metinleri ve taşmaları listeler
from run import *
import re
JS="""()=>{const out=new Set(), tr=/[çğışöüÇĞİŞÖÜ]/;
 const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT); let n;
 while(n=w.nextNode()){const e=n.parentElement; if(!e||e.closest('.noi18n,textarea,script,style,#lang'))continue; if(tr.test(n.data))out.add(n.data.trim())}
 for(const e of document.querySelectorAll('[placeholder],[aria-label],[alt]')){if(e.closest('#lang,.noi18n')||e.id=='lang')continue; for(const a of ['placeholder','aria-label','alt']){const v=e.getAttribute(a); if(v&&tr.test(v))out.add(v)}}
 for(const t of document.querySelectorAll('textarea')) if(!t.readOnly && tr.test(t.value)) out.add(t.value);
 return {left:[...out], over:document.documentElement.scrollWidth>innerWidth+1}}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(locale='en-US',viewport={'width':360,'height':780}); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        B='http://127.0.0.1:8765/index.html'; await pg.goto(B)
        ids=await pg.evaluate("()=>TOOLS.map(t=>t.id)"); cats=await pg.evaluate("()=>CATS.map(c=>c[0])")
        left={}; over=[]
        for h in ['#/','#/kategoriler','#/favoriler','#/gecmis','#/ayarlar','#/dosya']+['#/k/'+c for c in cats]+['#/a/'+i for i in ids]:
            await pg.goto(B+h); await asyncio.sleep(0.12); r=await pg.evaluate(JS)
            for s in r['left']: left.setdefault(s,h)
            if r['over']: over.append(h)
        ok=[]
        def chk(n,c): ok.append(bool(c)); print('OK  ' if c else 'FAIL',n)
        left.pop('Case conversion that respects Turkish İ/ı',None); chk('çevrilmemiş metin yok',not left); [print('   ',repr(k)[:90],v) for k,v in left.items()]
        chk('yatay taşma yok',not over); print(over)
        # sonuç metinleri
        await pg.goto(B+'#/a/yuzde'); await pg.locator('button.go').click(); await pg.wait_for_selector('.results textarea')
        v=await pg.locator('.results textarea').input_value(); chk('KDV sonucu İngilizce', v.startswith('VAT:') and 'Gross:' in v)
        await pg.goto(B+'#/a/birim'); await pg.select_option('#main select >> nth=0','Ağırlık'); chk('birim dönüştürme', 'pound' not in (await pg.locator('.big').inner_text()) and any(c.isdigit() for c in await pg.locator('.big').inner_text()))
        await pg.goto(B+'#/'); await pg.fill('.search','compress image'); chk('İngilizce arama', 'Compress Image' in await pg.locator('#main .tools b').all_inner_texts())
        await pg.goto(B+'#/x'); await pg.goto(B+'#/a/gorsel-sikistir'); await pg.locator('#main .drop input').set_input_files('in/foto.jpg'); await pg.fill('[data-key=maxkb]','20')
        await pg.locator('button.go').click(); await pg.wait_for_selector('.results .file')
        size=await pg.evaluate("async()=>{const u=document.querySelector('.results img').src; return (await (await fetch(u)).blob()).size}"); chk(f'hedef boyut 20 KB ({size} bayt)', 0<size<=20480)
        await pg.goto(B+'#/'); await asyncio.sleep(0.3)
        async with pg.expect_navigation(): await pg.locator('#lang').click()
        await asyncio.sleep(0.3); chk('TR’ye geçiş', 'Ana sayfa' in await pg.locator('#tabs').inner_text())
        chk('konsol hatası yok', not errs); print(errs[:5]); print(sum(ok),'/',len(ok)); await b.close()
asyncio.run(main())
