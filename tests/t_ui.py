from run import *
from pypdf import PdfReader
from PIL import Image
res=[]
def chk(n,c,info=''): res.append((n,bool(c))); print(('OK  ' if c else 'FAIL'),n,'' if c else str(info)[:500],flush=True)
B='http://127.0.0.1:8765/index.html'
async def go(pg,h): await pg.goto(B+'#/x'); await pg.goto(B+h); await asyncio.sleep(0.4)
async def last(pg):
    r=await pg.evaluate("""async()=>{const f=window.__last.files[0];const u=await new Promise(o=>{const x=new FileReader();x.onload=()=>o(x.result);x.readAsDataURL(f.blob)});return [f.name,u.split(',').pop()]}""")
    p='out/ui_'+r[0]; open(p,'wb').write(base64.b64decode(r[1])); return p
async def hook(pg): await pg.evaluate("()=>{if(!window.__h){window.__h=1;const o=window.outputView;window.outputView=r=>{window.__last=r;return o(r)}}window.__last=null}")
async def waitlast(pg):
    for _ in range(300):
        if await pg.evaluate('()=>!!window.__last'): return True
        await asyncio.sleep(0.2)
async def main():
    async with async_playwright() as p:
        b,pg=await boot(p)
        await go(pg,'#/'); await pg.screenshot(path='out/s_home.png')
        ids=await pg.evaluate('()=>TOOLS.map(t=>t.id)'); print('araç sayısı',len(ids),'benzersiz',len(set(ids)))
        cats=await pg.evaluate('()=>CATS.map(c=>[c[1],TOOLS.filter(t=>t.cat===c[0]).length])'); print(cats)
        bad=[]
        for i in ids:
            n=len(pg.errors); await go(pg,'#/a/'+i)
            if len(pg.errors)>n or not await pg.locator('.toolhead h2').count(): bad.append((i,pg.errors[n:]))
        chk('tüm araç sayfaları açılıyor',not bad,bad)
        await go(pg,'#/'); await pg.fill('.search','sikistir'); n=await pg.locator('.tools li').count(); chk('arama (Türkçe harfsiz)',n>=3,n)
        await pg.locator('.star').first.click(); await go(pg,'#/favoriler'); chk('favori',await pg.locator('.tools li').count()==1)
        # tarama
        await go(pg,'#/a/tara'); await hook(pg)
        await pg.locator('input[type=file]').set_input_files('in/foto.jpg'); await pg.wait_for_selector('.review',timeout=30000); await asyncio.sleep(0.5)
        await pg.screenshot(path='out/s_scan.png',full_page=True)
        await pg.get_by_role('button',name='Köşeler').click(); await pg.wait_for_selector('.cropper .quad')
        pts=await pg.evaluate("()=>document.querySelector('.quad polygon').getAttribute('points')")
        xy=[tuple(map(float,x.split(','))) for x in pts.split()]
        exp=[(15,8.75),(84.2,13.1),(78.3,88.7),(9.2,83.1)]
        chk('kenar algılama',all(abs(a-c)<2.5 and abs(d-e)<2.5 for (a,d),(c,e) in zip(xy,exp)),xy)
        await pg.get_by_role('button',name='Uygula').click(); await pg.wait_for_selector('.review'); await pg.get_by_role('button',name='Bitti').click(); await asyncio.sleep(0.5)
        await pg.get_by_text('PDF oluştur').click(); await waitlast(pg)
        f=await last(pg); r=PdfReader(f); chk('tarama PDF',len(r.pages)==1,f)
        r.pages[0].images[0].image.save('out/s_warp.jpg')
        await pg.evaluate('()=>window.__last=null'); await pg.get_by_text('Metni tanı (OCR)').click(); await waitlast(pg)
        t=await pg.evaluate('()=>window.__last.text'); chk('tarama OCR','450 TL' in t and 'FATURA' in t,t)
        await go(pg,'#/a/belgeler'); chk('belge arşivi',await pg.locator('.file').count()==1)
        await go(pg,'#/a/tara'); await pg.get_by_role('button',name='Kamerayla tara').click(); await pg.wait_for_selector('.shutter'); await asyncio.sleep(1.5); await pg.locator('.shutter').click(); await pg.wait_for_selector('.scr-done:visible',timeout=20000); chk('tarama kamera',True)
        await pg.get_by_role('button',name='Kapat').click()
        # tasarım
        for k in ['png','pdf','jpg']:
            await go(pg,'#/a/tasarim'); await hook(pg); await pg.get_by_text(k.upper()+' olarak al').click(); await waitlast(pg); f=await last(pg)
            chk('tasarım '+k,len(PdfReader(f).pages)==1 if k=='pdf' else Image.open(f).size==(1080,1080),f)
        await go(pg,'#/a/tasarim'); await pg.get_by_text('+ Metin').click(); await pg.locator('#main textarea').fill('Deneme Şğ'); await pg.locator('input[type=file]').set_input_files('in/logo.png'); await asyncio.sleep(0.8)
        await pg.select_option('select[aria-label=Şablon]','bos') if False else None
        d=await pg.evaluate("()=>JSON.parse(localStorage.getItem('ac.design'))"); chk('tasarım metin+görsel+kayıt',any(i.get('text')=='Deneme Şğ' for i in d['items']) and d['items'][-1]['type']=='image')
        await pg.screenshot(path='out/s_design.png',full_page=True)
        for tpl in ['poster','cv','davetiye','kartvizit','logo','hikaye','afis']:
            pg.once('dialog',lambda x: asyncio.ensure_future(x.accept()))
            await pg.select_option('select[aria-label=Şablon]',tpl); await asyncio.sleep(0.2); await pg.locator('canvas.design').screenshot(path=f'out/s_t_{tpl}.png')
        # hesap / birim
        await go(pg,'#/a/hesap')
        v=await pg.evaluate("()=>[calc('2+3*4'),calc('(1,5+1,5)^2'),calc('200+10%'),calc('√9×2'),calc('50%'),calc('-2^2')]"); chk('hesap',v[:5]==[14,9,220,6,0.5],v)
        e=await pg.evaluate("()=>{try{calc('1/0');return 0}catch(e){return e.message}}"); chk('sıfıra bölme',bool(e))
        await go(pg,'#/a/birim'); await pg.select_option('select[aria-label=Tür]','Sıcaklık'); await pg.fill('input[aria-label=Değer]','100'); t=await pg.text_content('.big'); chk('birim °C→°F',t.startswith('212'),t)
        await go(pg,'#/a/notlar'); await pg.get_by_text('+ Yeni not').click(); await pg.fill('#main textarea','Alışveriş listesi'); await go(pg,'#/a/notlar'); chk('not kalıcı',await pg.get_by_text('Alışveriş listesi').count()>0)
        await go(pg,'#/a/renk'); t=await pg.input_value('#main textarea'); chk('renk','rgb(47, 111, 237)' in t,t)
        await go(pg,'#/a/markdown'); await asyncio.sleep(0.5); chk('markdown',await pg.locator('.preview h1').count()==1)
        await go(pg,'#/a/ses-kaydet'); await hook(pg); await pg.get_by_text('Kayda başla').click(); await asyncio.sleep(1.5); await pg.get_by_text('Kaydı bitir').click(); ok=await waitlast(pg); chk('ses kaydı',ok and os.path.getsize(await last(pg))>1000,pg.errors[-3:])
        # kamerayla QR: sahte kamera yerine canvas akışı
        await go(pg,'#/a/qr-oku'); await hook(pg)
        await pg.evaluate("""async()=>{await lib('qrcode.js');const b=await qrPng('KAMERA-TEST');const im=await createImageBitmap(b);const c=document.createElement('canvas');c.width=c.height=800;const g=c.getContext('2d');setInterval(()=>g.drawImage(im,0,0,800,800),100);g.drawImage(im,0,0,800,800);navigator.mediaDevices.getUserMedia=async()=>c.captureStream(10)}""")
        await pg.get_by_text('Kamerayla tara').click(); ok=await waitlast(pg); t=ok and await pg.evaluate('()=>window.__last.text'); chk('kamera QR',ok and 'KAMERA-TEST' in t,pg.errors[-3:])
        await go(pg,'#/ayarlar'); await pg.select_option('#main select >> nth=1','dark'); await go(pg,'#/'); await pg.screenshot(path='out/s_dark.png')
        await go(pg,'#/kategoriler'); w=await pg.evaluate('()=>document.documentElement.scrollWidth'); chk('yatay taşma yok',w<=390,w)
        print('console:',[e[:200] for e in pg.errors][:6]); print(sum(c for _,c in res),'/',len(res)); await b.close()
asyncio.run(main())
