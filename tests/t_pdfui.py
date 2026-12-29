"""PDF çalışma alanları: düzenleyici, sıkıştırma, imzala-yaz."""
import os, io, numpy as np
from PIL import Image
from pypdf import PdfReader
from reportlab.pdfgen import canvas as RC
from run import *
B='http://127.0.0.1:8765/index.html'
rs=[]
def chk(n,c,e=''): rs.append(bool(c)); print('OK  ' if c else 'HATA',n,'' if c else e)
# fotoğraf ve seçilebilir yazı içeren PDF
a=np.random.default_rng(1).integers(0,60,(2400,3200,3)); a+=np.linspace(0,190,3200,dtype=int)[None,:,None]
Image.fromarray(a.astype('uint8')).save('in/buyuk.jpg',quality=97)
c=RC.Canvas('in/foto-belge.pdf',pagesize=(595,842)); c.drawString(50,800,'Secilebilir yazi 12345'); c.drawImage('in/buyuk.jpg',50,300,495,371); c.showPage(); c.save()
txt=lambda f:[p.extract_text() for p in PdfReader(f).pages]
async def dl(pg,i=0):
    d=await pg.evaluate("""async i=>{const a=document.querySelectorAll('#main .results .file')[i];const btn=a.querySelector('button');let got;const o=window.saveFile;window.saveFile=(f)=>got=f;btn.click();window.saveFile=o;
      const buf=new Uint8Array(await got.blob.arrayBuffer());let s='';for(let k=0;k<buf.length;k+=32768)s+=String.fromCharCode.apply(null,buf.subarray(k,k+32768));return btoa(s)}""",i)
    import base64; f=f'out/ui{i}.pdf'; open(f,'wb').write(base64.b64decode(d)); return f
async def noover(pg): return await pg.evaluate("()=>document.documentElement.scrollWidth<=innerWidth")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(locale='tr-TR',viewport={'width':390,'height':844},has_touch=False)
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: m.type=='error' and errs.append(m.text))
        async def go(t): await pg.goto(B+'#/x'); await pg.goto(B+'#/a/'+t); await asyncio.sleep(.3)
        async def made(): await pg.wait_for_selector('#main .results .file, #main .error',timeout=60000)
        # birleştir
        await go('pdf-birlestir'); await pg.locator('#main input[type=file]').set_input_files(['in/a.pdf','in/b.pdf']); await pg.wait_for_selector('.pg'); await asyncio.sleep(1.5)
        chk('birleştir: 5 küçük resim',await pg.locator('.pg').count()==5); chk('taşma yok',await noover(pg))
        await pg.locator('#main input[type=file]').set_input_files('in/logo.png'); await asyncio.sleep(1); chk('görsel de eklenir',await pg.locator('.pg').count()==6)
        await pg.screenshot(path='out/p-birlestir.png')
        await pg.locator('button.go').click(); await made(); t=txt(await dl(pg)); chk('birleşik 6 sayfa, sıra doğru',len(t)==6 and 'sayfa 1' in t[0] and 'B sayfa 2' in t[4],t)
        # sürükleyerek sırala
        await go('pdf-duzenle'); await pg.locator('#main input[type=file]').set_input_files('in/a.pdf'); await pg.wait_for_selector('.pg'); await asyncio.sleep(1)
        g=await pg.locator('.pg-grip').nth(0).bounding_box(); t2=await pg.locator('.pg').nth(1).bounding_box()
        await pg.mouse.move(g['x']+24,g['y']+24); await pg.mouse.down(); await pg.mouse.move(t2['x']+t2['width']/2,t2['y']+60,steps=10); await pg.mouse.up()
        await pg.locator('button.go').click(); await made(); o=[x.split()[2] for x in txt(await dl(pg))]; chk('sürükle-bırak sıralama',o==['2','1','3'],o)
        await pg.get_by_role('button',name='Geri al').click()
        await pg.locator('.pg-body').nth(1).click(); await pg.get_by_role('button',name='Döndür').click(); await pg.locator('button.go').click(); await asyncio.sleep(1); await made()
        r=PdfReader(await dl(pg)); chk('yalnız seçili sayfa döner',[x.rotation for x in r.pages]==[0,90,0],[x.rotation for x in r.pages])
        chk('geri al sırayı döndürdü',[x.extract_text().split()[2] for x in r.pages]==['1','2','3'])
        await pg.get_by_role('button',name='Seçilenleri ayrı PDF yap').click(); await asyncio.sleep(1.5); chk('ayır',txt(await dl(pg))[0].split()[2]=='2')
        await pg.get_by_role('button',name='Sil').click(); await pg.locator('button.go').click(); await asyncio.sleep(1.5); chk('sil',[x.split()[2] for x in txt(await dl(pg))]==['1','3'])
        await pg.locator('input[aria-label="Sayfa numarasıyla seç"]').fill('2'); await pg.locator('input[aria-label="Sayfa numarasıyla seç"]').press('Tab'); chk('numarayla seç',await pg.locator('.pg.picked').count()==1)
        await pg.locator('.pg-body').nth(1).click(); await pg.get_by_role('button',name='Her sayfayı ayrı dosya yap').click(); await asyncio.sleep(2); chk('her sayfa ayrı',await pg.locator('#main .results .file').count()==2)
        await pg.screenshot(path='out/p-duzenle.png')
        await go('pdf-bol'); chk('eski adres yönlenir',pg.url.endswith('#/a/pdf-duzenle'),pg.url)
        # sıkıştır
        await go('pdf-sikistir'); await pg.locator('#main .drop input').set_input_files('in/foto-belge.pdf'); await pg.locator('button.go').click(); await made()
        f=await dl(pg); s0,s1=os.path.getsize('in/foto-belge.pdf'),os.path.getsize(f); r=PdfReader(f); img=r.pages[0].images[0].image
        chk('sıkıştırma küçültür',s1<s0*0.5,(s0,s1)); chk('yazı seçilebilir kalır','Secilebilir yazi 12345' in r.pages[0].extract_text()); chk('görsel okunur ve 1800 px',max(img.size)==1800,img.size)
        import shutil; shutil.copy('out/ui0.pdf','out/once.pdf'); await go('pdf-sikistir'); await pg.locator('#main .drop input').set_input_files('out/once.pdf'); await pg.locator('button.go').click(); await asyncio.sleep(1.5); chk('küçülmeyen dosya dürüstçe söylenir','küçülmedi' in await pg.locator('#main [aria-live]').last.inner_text())
        # imzala ve yaz
        await pg.evaluate("()=>localStorage.removeItem('ac.signature')")
        await go('pdf-imzala'); await pg.locator('#main input[type=file]').set_input_files('in/a.pdf'); await pg.wait_for_selector('.sheet-page'); await asyncio.sleep(1)
        await pg.get_by_role('button',name='İmza',exact=True).click(); s=pg.locator('.modal canvas'); bx=await s.bounding_box()
        await pg.mouse.move(bx['x']+30,bx['y']+40); await pg.mouse.down(); await pg.mouse.move(bx['x']+220,bx['y']+100,steps=8); await pg.mouse.up(); await pg.get_by_role('button',name='Kullan').click(); await pg.wait_for_selector('.item.img'); await asyncio.sleep(.4)
        k=await pg.locator('.item.img .knob').bounding_box(); w0=(await pg.locator('.item.img').bounding_box())['width']
        await pg.mouse.move(k['x']+22,k['y']+22); await pg.mouse.down(); await pg.mouse.move(k['x']+72,k['y']+32,steps=5); await pg.mouse.up(); chk('imza boyutlanır',(await pg.locator('.item.img').bounding_box())['width']>w0+30)
        x0=await pg.locator('.item.img').bounding_box(); await pg.mouse.move(x0['x']+20,x0['y']+10); await pg.mouse.down(); await pg.mouse.move(x0['x']+40,x0['y']+110,steps=5); await pg.mouse.up(); chk('imza taşınır',(await pg.locator('.item.img').bounding_box())['y']>x0['y']+60)
        await pg.get_by_role('button',name='Yazı',exact=True).click(); await pg.locator('.item-edit input[type=text]').fill('Eklenen Şğİ yazı'); await asyncio.sleep(.4)
        t0=await pg.locator('.item.text').bounding_box(); await pg.mouse.move(t0['x']+10,t0['y']+5); await pg.mouse.down(); await pg.mouse.move(t0['x']+10,t0['y']-90,steps=5); await pg.mouse.up()
        await pg.get_by_role('button',name='Tarih').click(); await pg.get_by_role('button',name='Onay').click(); await pg.get_by_role('button',name='Ögeyi sil').click(); chk('öge silinir',await pg.locator('.item').count()==3)
        await pg.screenshot(path='out/p-imza.png'); chk('taşma yok (imza)',await noover(pg))
        await pg.locator('button.go').click(); await made(); r=PdfReader(await dl(pg)); t=r.pages[0].extract_text()
        chk('imza ve yazı PDF\'e işlendi',len(r.pages[0].images)==1 and 'Eklenen Şğİ yazı' in t and '2026' in t,t)
        import subprocess; subprocess.run(['pdftoppm','-r','50','-png','-f','1','-l','1','out/ui0.pdf','out/p-sonuc'])
        await go('pdf-imzala'); await pg.locator('#main input[type=file]').set_input_files('in/a.pdf'); await pg.wait_for_selector('.sheet-page'); await pg.get_by_role('button',name='İmza',exact=True).click(); await asyncio.sleep(.3); chk('imza hatırlanır',await pg.locator('.modal').count()==0 and await pg.locator('.item.img').count()==1)
        chk('konsol temiz',not errs,errs[:5])
        await b.close()
    print(sum(rs),'/',len(rs))
asyncio.run(main())
