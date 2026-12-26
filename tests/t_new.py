from run import *
from pypdf import PdfReader
from PIL import Image
res=[]
def chk(n,c,info=''): res.append((n,bool(c))); print(('OK  ' if c else 'FAIL'),n,'' if c else str(info)[:400],flush=True)
B='http://127.0.0.1:8765/index.html'
async def go(pg,h):
    await pg.goto(B+'#/x'); await pg.goto(B+h); await asyncio.sleep(0.3)
    await pg.evaluate("()=>{if(!window.__h){window.__h=1;const o=window.outputView;window.outputView=r=>{window.__last=r;return o(r)}}window.__last=null}")
async def last(pg):
    for _ in range(200):
        if await pg.evaluate('()=>!!window.__last'): break
        await asyncio.sleep(0.2)
    n,d=await pg.evaluate("""async()=>{const f=window.__last.files[0];const u=await new Promise(o=>{const x=new FileReader();x.onload=()=>o(x.result);x.readAsDataURL(f.blob)});return [f.name,u.split(',').pop()]}""")
    open('out/new_'+n,'wb').write(base64.b64decode(d)); return 'out/new_'+n
async def drag(pg,sel,a,b):
    el=pg.locator(sel); await el.scroll_into_view_if_needed(); bx=await el.bounding_box()
    await pg.mouse.move(bx['x']+bx['width']*a[0],bx['y']+bx['height']*a[1]); await pg.mouse.down(); await pg.mouse.move(bx['x']+bx['width']*b[0],bx['y']+bx['height']*b[1],steps=6); await pg.mouse.up()
async def main():
    async with async_playwright() as p:
        b,pg=await boot(p)
        await go(pg,'#/a/pdf-duzenle'); await pg.locator('input[type=file]').set_input_files('in/a.pdf'); await pg.wait_for_selector('button.go:not([hidden])')
        c=pg.locator('.pg')
        await c.nth(0).get_by_label('Arkaya taşı').click(); await c.nth(0).get_by_label('Döndür').click(); await c.nth(2).get_by_label('Sil').click()
        await pg.locator('button.go').click(); r=PdfReader(await last(pg))
        got=[(x.extract_text().split()[2],x.rotation) for x in r.pages]; chk('pdf düzenleyici: sırala+döndür+sil',got==[('2',90),('1',0)],got)
        await go(pg,'#/a/gorsel-isaretle'); await pg.locator('input[type=file]').set_input_files('in/yazi.png'); await pg.wait_for_selector('canvas.markup:not([hidden])')
        await pg.select_option('#main select','black'); await drag(pg,'canvas.markup',(0.05,0.08),(0.8,0.16))
        await pg.select_option('#main select','arrow'); await drag(pg,'canvas.markup',(0.2,0.8),(0.6,0.7))
        await pg.select_option('#main select','box'); await drag(pg,'canvas.markup',(0.1,0.85),(0.5,0.95)); await pg.get_by_text('Geri al').click()
        await pg.get_by_text('Görseli hazırla').click(); im=Image.open(await last(pg)).convert('RGB')
        chk('karartma uygulandı',im.getpixel((300,130))==(0,0,0),im.getpixel((300,130)))
        chk('geri al',im.getpixel((80,int(1100*0.9)))==(255,255,255),im.getpixel((80,990)))
        await pg.select_option('#main select','pixel'); await drag(pg,'canvas.markup',(0.05,0.2),(0.8,0.3))
        chk('mozaik hatasız',not pg.errors,pg.errors)
        r=await run(pg,'yuzde',fields={'m':'ayir','a':1200,'b':20}); chk('KDV ayırma','1.000,00' in r.get('text',''),r)
        r=await run(pg,'kredi',fields={'p':100000,'r':3,'n':12}); chk('kredi taksit','10.046,21' in r.get('text',''),r)
        # renk seçici gerçekten sonucu etkiliyor mu
        await go(pg,'#/a/qr-metin'); await pg.fill('#main textarea','x'); await pg.get_by_label('Renk #d7263d').click(); await pg.locator('button.go').click()
        cols=Image.open(await last(pg)).convert('RGB').getcolors(); chk('QR rengi seçiciden',any(c==(215,38,61) for _,c in cols),cols)
        await pg.get_by_text('Karıştır').click(); await pg.get_by_label('Renk tonu').evaluate("e=>{e.value=120;e.dispatchEvent(new Event('input',{bubbles:true}))}")
        v=await pg.input_value('input.hex'); chk('karıştırıcı',v=='#19e619',v)
        await go(pg,'#/a/tasarim'); n=await pg.evaluate("()=>JSON.parse(localStorage.getItem('ac.design')).items.length"); await pg.get_by_text('+ Metin').click(); await pg.get_by_text('Geri al').click()
        m=await pg.evaluate("()=>JSON.parse(localStorage.getItem('ac.design')).items.length"); chk('tasarımda geri al',n==m,(n,m))
        print('console:',pg.errors[:5]); print(sum(c for _,c in res),'/',len(res)); await b.close()
asyncio.run(main())
