from run import *
import json
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(locale='tr-TR',viewport={'width':390,'height':844}); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.on('console',lambda m:m.type=='error' and errs.append(m.text))
        B='http://127.0.0.1:8765/index.html'; ok=[]
        def chk(n,c): ok.append(bool(c)); print('OK  ' if c else 'FAIL',n)
        async def names(): return await pg.locator('#main .tools b').all_inner_texts()
        async def wait(js):
            for _ in range(200):
                if await pg.evaluate(js): return True
                await asyncio.sleep(0.1)
            return False
        await pg.goto(B)
        await pg.locator('.start input').set_input_files('in/a.pdf'); await wait("()=>location.hash=='#/dosya'"); await asyncio.sleep(0.3)
        n=await names(); chk('PDF için araçlar', len(n)>12 and any('Sıkıştır' in x for x in n) and not any('Birleştir' in x for x in n))
        await pg.locator('#main .tools a[href="#/a/pdf-sikistir"]').click(); await asyncio.sleep(0.4)
        chk('dosya araca aktarıldı', 'a.pdf' in await pg.locator('.filelist').inner_text())
        await pg.goto(B+'#/x'); await pg.goto(B+'#/'); await pg.locator('.start input').set_input_files('in/a.pdf'); await asyncio.sleep(0.4)
        await pg.locator('#main .tools a[href="#/a/pdf-dondur"]').click(); await asyncio.sleep(0.3)
        await pg.locator('button.go').click(); await pg.wait_for_selector('.results')
        await pg.get_by_role('button',name='Devam et →').click(); await asyncio.sleep(0.4)
        chk('sonuçla devam', await pg.evaluate("()=>location.hash")=='#/dosya' and '.pdf' in await pg.locator('.filelist').inner_text())
        await pg.locator('#main .tools a[href="#/a/pdf-duzenle"]').click()
        chk('sayfa düzenleyiciye aktarım', await wait("()=>document.querySelector('.pg')!==null"))
        await pg.goto(B+'#/a/pdf-sikistir'); await asyncio.sleep(0.3)
        chk('normal açılışta dosya taşınmaz', await pg.locator('.filelist li').count()==0)
        await pg.goto(B+'#/x'); await pg.goto(B+'#/'); await pg.locator('.start input').set_input_files(['in/a.pdf','in/b.pdf']); await asyncio.sleep(0.5)
        n=await names(); chk('iki PDF: birleştir önerilir', any('Birleştir' in x for x in n) and not any('Sıkıştır' in x for x in n))
        for tool,sel in [('gorsel-isaretle',"canvas.markup:not([hidden])"),('tara','.quad'),('renk','canvas.full'),('gorsel-kirp','.filelist li'),('ocr','.filelist li'),('qr-oku','.filelist li')]:
            await pg.goto(B+'#/x'); await pg.goto(B+'#/'); await pg.locator('.start input').set_input_files('in/yazi.png'); await asyncio.sleep(0.4)
            await pg.locator(f'#main .tools a[href="#/a/{tool}"]').click()
            chk('görsel → '+tool, await wait(f"()=>!!document.querySelector('{sel}')"))
        await pg.goto(B+'#/x'); await pg.goto(B+'#/')
        for q,want in [('resmi küçült',None),('resim küçült','Görsel Sıkıştır'),('karekod','QR'),('fotoğraf kes','Kırp')]:
            if not want: continue
            await pg.fill('.search',q); n=await names(); chk('arama: '+q, any(want.lower() in x.lower() for x in n)); 
        await pg.goto(B+'#/a/pdf-sikistir'); sel=pg.locator('#main .form select, #main .form input[type=range]').first
        v=await sel.evaluate("e=>{ if(e.tagName=='SELECT'){e.selectedIndex=e.options.length-1}else{e.value=e.max;e.dispatchEvent(new Event('input'))} return e.value}")
        await pg.locator('#main .drop input').set_input_files('in/a.pdf'); await pg.locator('button.go').click(); await pg.wait_for_selector('.results')
        await pg.goto(B+'#/x'); await pg.goto(B+'#/a/pdf-sikistir'); chk('ayar hatırlandı', await pg.locator('#main .form select, #main .form input[type=range]').first.input_value()==v)
        # Android paylaşımı (köprü taklidi)
        await pg.route('**/shared/0', lambda r: r.fulfill(body=open('in/a.pdf','rb').read(), content_type='application/octet-stream'))
        await pg.goto(B+'#/'); await pg.evaluate("""()=>{window.Android={sharedList:()=>JSON.stringify([{id:0,name:'gelen.pdf',type:'application/pdf'}])}; return receiveShared()}""")
        await asyncio.sleep(0.5); chk('paylaşılan dosya açıldı', 'gelen.pdf' in await pg.locator('.filelist').inner_text() and len(await names())>10)
        chk('konsol temiz', not errs); print(errs[:5]); print(sum(ok),'/',len(ok))
        await pg.goto(B+'#/x'); await b.close()
asyncio.run(main())
