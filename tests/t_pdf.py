from run import *
from pypdf import PdfReader
from PIL import Image
res=[]
def chk(name,cond,info=''): res.append((name,bool(cond))); print(('OK  ' if cond else 'FAIL'),name,'' if cond else info)
txt=lambda p,pw=None: [pg.extract_text() for pg in PdfReader(p,password=pw).pages]
async def main():
    async with async_playwright() as p:
        b,pg=await boot(p)
        async def t(name,tool,files,fields,check,pre=None):
            try:
                r=await run(pg,tool,files,fields,pre)
                if 'err' in r: return chk(name,False,r['err'])
                chk(name,check(r),str({k:r[k] for k in('text','note','files')})[:300])
            except Exception as e: chk(name,False,repr(e)[:400])
        await t('birlestir','pdf-birlestir',['a.pdf','b.pdf'],{},lambda r:len(txt(r['files'][0]))==5 and 'B sayfa 2' in txt(r['files'][0])[4])
        await t('bol','pdf-bol',['a.pdf'],{'range':'2-3'},lambda r:len(txt(r['files'][0]))==2 and 'sayfa 2' in txt(r['files'][0])[0])
        await t('bol-ayri','pdf-bol',['a.pdf'],{'each':True},lambda r:len(r['files'])==3)
        await t('sil','pdf-sil',['a.pdf'],{'range':'2'},lambda r:[s.split()[2] for s in txt(r['files'][0])]==['1','3'])
        await t('sirala','pdf-sirala',['a.pdf'],{'order':'3,1,2'},lambda r:[s.split()[2] for s in txt(r['files'][0])]==['3','1','2'])
        await t('dondur','pdf-dondur',['a.pdf'],{'deg':'90'},lambda r:PdfReader(r['files'][0]).pages[0].rotation==90)
        await t('kirp','pdf-kirp',['a.pdf'],{'ust':10},lambda r:float(PdfReader(r['files'][0]).pages[0].cropbox.height)<750)
        await t('sikistir','pdf-sikistir',['a.pdf'],{'level':'hafif'},lambda r:r['files'] or 'küçülmedi' in r['note'])
        await t('sifrele','pdf-kilitle',['a.pdf'],{'p':'gizli123','p2':'gizli123'},lambda r:PdfReader(r['files'][0]).is_encrypted and 'sayfa 1' in txt(r['files'][0],'gizli123')[0])
        os.system("cp out/pdf-kilitle__a-sifreli.pdf in/k.pdf")
        await t('sifre-kaldir','pdf-sifre-kaldir',['k.pdf'],{'p':'gizli123','ok':True},lambda r:not PdfReader(r['files'][0]).is_encrypted and 'sayfa 3' in txt(r['files'][0])[2])
        r=await run(pg,'pdf-sifre-kaldir',['k.pdf'],{'p':'yanlis','ok':True}); chk('yanlis-parola',r.get('err','').find('yanlış')>0,r)
        import pikepdf
        pikepdf.open('in/a.pdf').save('in/k256.pdf',encryption=pikepdf.Encryption(user='abc123',owner='abc123',R=6))
        await t('sifre-kaldir-aes256','pdf-sifre-kaldir',['k256.pdf'],{'p':'abc123','ok':True},lambda r:'Şeker' in txt(r['files'][0])[0])
        open('in/bozuk.pdf','wb').write(b'bu pdf degil'*20)
        r=await run(pg,'pdf-bol',['bozuk.pdf']); chk('bozuk-pdf',bool(r.get('err')),r)
        await t('pdf-gorsel','pdf-gorsel',['a.pdf'],{},lambda r:len(r['files'])==3 and Image.open(r['files'][0]).size==(1190,1684))
        await t('gorsel-pdf','gorsel-pdf',['resim.jpg','logo.png'],{},lambda r:len(PdfReader(r['files'][0]).pages)==2)
        await t('pdf-metin','pdf-metin',['a.pdf'],{},lambda r:'Şeker çiğdem ığüş' in r['text'])
        await t('pdf-ocr','pdf-ocr',['a.pdf'],{'range':'1'},lambda r:'sayfa 1' in r['text'] and 'Şeker' in r['text'])
        async def sign(page):
            s=page.locator('canvas.sig'); await s.scroll_into_view_if_needed(); bx=await s.bounding_box()
            await page.mouse.move(bx['x']+20,bx['y']+40); await page.mouse.down(); await page.mouse.move(bx['x']+200,bx['y']+90,steps=8); await page.mouse.up()
            await page.locator('.pos canvas').click(position={'x':100,'y':300})
        await t('imzala','pdf-imzala',['a.pdf'],{},lambda r:len(PdfReader(r['files'][0]).pages[0].images)==1,sign)
        async def tap(page): await page.locator('.pos canvas').click(position={'x':80,'y':200})
        await t('yazi','pdf-yazi',['a.pdf'],{'text':'Eklenen Şğİ yazı'},lambda r:'Eklenen Şğİ yazı' in txt(r['files'][0])[0],tap)
        await t('filigran','pdf-filigran',['a.pdf'],{'text':'GİZLİDİR'},lambda r:all('GİZLİDİR' in s for s in txt(r['files'][0])))
        await t('numara','pdf-numara',['a.pdf'],{'fmt':'nt'},lambda r:'2 / 3' in txt(r['files'][0])[1])
        await t('metadata','pdf-bilgi',['a.pdf'],{'mode':'set','title':'Deneme Başlık'},lambda r:PdfReader(r['files'][0]).metadata.title=='Deneme Başlık')
        os.system("cp out/pdf-bilgi__a-bilgi.pdf in/m.pdf")
        await t('metadata-temizle','pdf-bilgi',['m.pdf'],{'mode':'clear'},lambda r:not (PdfReader(r['files'][0]).metadata or {}).get('/Title') and b'Deneme' not in open(r['files'][0],'rb').read())
        print('console:',pg.errors[:8]); print(sum(c for _,c in res),'/',len(res)); await b.close()
asyncio.run(main())
