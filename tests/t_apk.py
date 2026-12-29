from run import *
W=os.path.join(ROOT,'android','build','assets','www')
H='https://appassets.androidplatform.net/'
MOCK="""window.__saved=[];window.Android={saveBegin(n,m){this.c={n,m,d:[]}},saveChunk(b){this.c.d.push(atob(b));return true},saveEnd(s){const t=this.c.d.join('');window.__saved.push([this.c.n,t.length,t,s])},speak(){return true},stopSpeaking(){}}"""
MIME={'js':'text/javascript','html':'text/html','css':'text/css','wasm':'application/wasm','png':'image/png','ttf':'font/ttf'}
async def handler(route):
    p=route.request.url[len(H):].split('?')[0].split('#')[0] or 'index.html'
    e=p.rsplit('.',1)[-1]; f=os.path.join(W,p+'z' if e=='gz' else p)
    if not os.path.isfile(f): return await route.fulfill(status=404,body='')
    await route.fulfill(status=200,body=open(f,'rb').read(),content_type=MIME.get(e,'application/octet-stream'))
async def main():
    async with async_playwright() as p:
        b,pg=await boot(p); await pg.context.route(H+'**',handler); await pg.add_init_script(MOCK)
        async def go(tool,files,field=None):
            await pg.goto(H+'index.html#/'); await pg.goto(H+'index.html#/a/'+tool)
            await pg.locator('#main input[type=file]').first.set_input_files(['in/'+f for f in files]); await pg.locator('#main button.go').click()
            for _ in range(600):
                if await pg.locator('#main .results, #main .error').count(): break
                await asyncio.sleep(0.2)
            return await pg.evaluate("()=>[document.querySelector('#main .error')?.textContent||null, document.querySelector('#main textarea[readonly]')?.value||null]")
        err,t=await go('ocr',['yazi.png']); print('OCR (.gzz yolu):', err or ('OK' if '450 TL' in t else 'FAIL '+t))
        err,_=await go('pdf-birlestir',['a.pdf','b.pdf']); await pg.get_by_role('button',name='Kaydet',exact=True).click(); await asyncio.sleep(1)
        s=await pg.evaluate("()=>window.__saved.map(x=>[x[0],x[1],x[2].slice(0,5),x[3]])"); print('PDF kaydetme:',err or s)
        err,_=await go('video-ses',['v.mp4']); print('FFmpeg:',err or 'OK', await pg.locator('#main audio').count())
        await pg.get_by_role('button',name='Paylaş').click(); await asyncio.sleep(1); print('Paylaş:',await pg.evaluate("()=>window.__saved.at(-1)[3]"))
        # büyük dosya: parçalı aktarım bütünlüğü
        await pg.goto(H+'index.html#/'); await pg.goto(H+'index.html#/a/tara'); await pg.locator('#main .drop input').set_input_files('in/s_wood.jpg'); await pg.wait_for_selector('.review',timeout=30000); await pg.get_by_role('button',name='Köşeler').click(); await pg.wait_for_selector('.cropper'); q=await pg.evaluate("()=>document.querySelector('.quad polygon').getAttribute('points')"); print('Belge köşesi (APK dosyaları):','OK' if not q.startswith('0,0 100,0') else 'FAIL '+q)
        ok=await pg.evaluate("""async()=>{const u=new Uint8Array(3000001).map((_,i)=>i*7%251);await saveFile(out('buyuk.bin',u));const x=window.__saved.at(-1);return x[1]===u.length&&[...u].every((v,i)=>x[2].charCodeAt(i)===v)}""")
        print('3 MB parçalı kayıt bütün:',ok); print('console:',pg.errors[:5]); await b.close()
asyncio.run(main())
