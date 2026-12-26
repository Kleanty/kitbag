from run import *
from PIL import Image
import numpy as np, subprocess, zipfile, io, time
res=[]
def chk(n,c,info=''): res.append((n,bool(c))); print(('OK  ' if c else 'FAIL'),n,'' if c else str(info)[:500],flush=True)
def probe(p): return subprocess.run(['ffprobe','-v','error','-show_entries','format=duration:stream=codec_type,codec_name,width,height','-of','json',p],capture_output=True,text=True).stdout
def dur(p): return float(json.loads(probe(p))['format']['duration'])
def V(p): return [s for s in json.loads(probe(p))['streams'] if s['codec_type']=='video'][0]
only=sys.argv[1:]
async def main():
    async with async_playwright() as p:
        b,pg=await boot(p)
        async def t(n,tool,files,fields,check,pre=None,grp=''):
            if only and grp not in only: return
            try:
                t0=time.time(); r=await run(pg,tool,files,fields,pre,timeout=150000)
                if 'err' in r: return chk(n,False,r['err'])
                chk(n,check(r),{k:r[k] for k in('text','note','files','html')})
            except Exception as e: chk(n,False,repr(e))
        G=dict(grp='img'); f0=lambda r:r['files'][0]; im=lambda r:Image.open(f0(r))
        await t('donustur-png','gorsel-donustur',['resim.jpg','logo.png'],{'type':'image/png'},lambda r:len(r['files'])==2 and im(r).format=='PNG',**G)
        await t('donustur-webp','gorsel-donustur',['resim.jpg'],{'type':'image/webp'},lambda r:im(r).format=='WEBP',**G)
        await t('sikistir','gorsel-sikistir',['resim.jpg'],{'q':30},lambda r:os.path.getsize(f0(r))<os.path.getsize('in/resim.jpg'),**G)
        await t('boyut','gorsel-boyutlandir',['resim.jpg'],{'pct':50},lambda r:im(r).size==(450,300),**G)
        await t('dondur','gorsel-dondur',['resim.jpg'],{},lambda r:im(r).size==(600,900),**G)
        async def crop(page):
            x=page.locator('.crop img'); await x.scroll_into_view_if_needed(); bx=await x.bounding_box()
            await page.mouse.move(bx['x']+bx['width']*.25,bx['y']+bx['height']*.25); await page.mouse.down(); await page.mouse.move(bx['x']+bx['width']*.75,bx['y']+bx['height']*.75,steps=5); await page.mouse.up()
        await t('kirp','gorsel-kirp',['resim.jpg'],{},lambda r:abs(im(r).size[0]-450)<6 and abs(im(r).size[1]-300)<6,crop,**G)
        await t('birlestir','gorsel-birlestir',['resim.jpg','logo.png'],{},lambda r:im(r).size==(300,500),**G)
        await t('filigran','gorsel-filigran',['resim.jpg'],{},lambda r:im(r).size==(900,600),**G)
        await t('renk','gorsel-renk',['resim.jpg'],{'gray':True},lambda r:np.abs(np.diff(np.array(im(r)).astype(int),axis=2)).mean()<3,**G)
        await t('arkaplan','arka-plan',['logo.png'],{},lambda r:im(r).getpixel((2,2))[3]==0 and im(r).getpixel((150,150))[3]==255,**G)
        await t('exif','exif',['resim.jpg'],{},lambda r:'TestKamera' in r['text'],**G)
        await t('exif-sil','exif',['resim.jpg'],{'mode':'strip'},lambda r:not im(r).getexif(),**G)
        await t('analiz','gorsel-analiz',['resim.jpg'],{},lambda r:'900 × 600' in r['text'] and '3:2' in r['text'],**G)
        await t('ocr','ocr',['yazi.png'],{},lambda r:'Toplam tutar 450 TL' in r['text'] and 'İstanbul' in r['text'],**G)
        open('in/bozuk.jpg','wb').write(b'xx'*50)
        if not only or 'img' in only:
            r=await run(pg,'gorsel-dondur',['bozuk.jpg']); chk('bozuk-gorsel','err' in r,r)
        D=dict(grp='doc')
        await t('json-yaml','veri-donustur',[],{'text':'{"a":1,"b":["ç"]}'},lambda r:'a: 1' in r['text'] and '- ç' in r['text'],**D)
        await t('csv-json','veri-donustur',['veri.csv'],{'from':'csv','to':'json'},lambda r:json.loads(r['text'])[0]=={'ad':'çay','adet':'3','kod':'007'},**D)
        await t('xml-json','veri-donustur',[],{'from':'xml','to':'json','text':'<a><b>1</b></a>'},lambda r:json.loads(r['text'])['a']['b']==1,**D)
        await t('json-xml','veri-donustur',[],{'to':'xml','text':'[{"x":1}]'},lambda r:'<x>1</x>' in r['text'],**D)
        await t('json-csv','veri-donustur',[],{'to':'csv','text':'[{"x":1,"y":"a,b"}]'},lambda r:'"a,b"' in r['text'],**D)
        await t('md-html','md-html',[],{'text':'# Selam'},lambda r:'<h1>Selam</h1>' in r['text'],**D)
        await t('html-md','md-html',[],{'m':'m','text':'<h2>Selam</h2>'},lambda r:'## Selam' in r['text'],**D)
        await t('docx-txt','docx',['belge.docx'],{},lambda r:'çiğ köfte' in r['text'],**D)
        from pypdf import PdfReader
        await t('docx-pdf','metin-pdf',['belge.docx'],{},lambda r:'çiğ köfte' in PdfReader(f0(r)).pages[0].extract_text(),**D)
        import openpyxl
        await t('xlsx-csv','excel-csv',['tablo.xlsx'],{},lambda r:'çay,3' in open(f0(r),encoding='utf-8-sig').read(),**D)
        await t('csv-xlsx','excel-csv',['veri.csv'],{},lambda r:openpyxl.load_workbook(f0(r)).active['C2'].value=='007' and openpyxl.load_workbook(f0(r)).active['B2'].value==3,**D)
        await t('zip','zip',['a.pdf','logo.png'],{},lambda r:sorted(zipfile.ZipFile(f0(r)).namelist())==['a.pdf','logo.png'],**D)
        os.system('cp out/zip__arsiv.zip in/z.zip 2>/dev/null')
        await t('zip-ac','zip-ac',['z.zip'],{},lambda r:len(r['files'])==2,**D)
        await t('gzip','gzip',['a.pdf'],{},lambda r:__import__('gzip').open(f0(r)).read()==open('in/a.pdf','rb').read(),**D)
        M=dict(grp='txt')
        await t('sayac','sayac',[],{'text':'Bir iki üç. Dört!'},lambda r:'Kelime: 4' in r['text'],**M)
        await t('diff','karsilastir',[],{'a':'x\ny','b':'x\nz'},lambda r:'1 eklenen, 1 silinen' in r['note'],**M)
        await t('harf','harf',[],{'text':'istanbul ılık'},lambda r:r['text']=='İSTANBUL ILIK',**M)
        await t('json','json',[],{'text':'{"a":1}'},lambda r:'"a": 1' in r['text'],**M)
        await t('b64','base64',[],{'text':'çay'},lambda r:r['text']=='w6dheQ==',**M)
        await t('url','url',[],{'text':'a b&ç'},lambda r:r['text']=='a%20b%26%C3%A7',**M)
        if not only or 'txt' in only:
            r=await run(pg,'sifrele',fields={'text':'gizli şey','p':'abc'}); r2=await run(pg,'sifrele',fields={'text':r.get('text',''),'p':'abc','m':'d'}); chk('aes',r2.get('text')=='gizli şey',(r,r2))
        import hashlib
        await t('hash','hash',[],{'text':'abc'},lambda r:hashlib.sha256(b'abc').hexdigest() in r['text'],**M)
        await t('regex','regex',[],{'re':r'\d+','text':'a12b345'},lambda r:r['note']=='2 eşleşme',**M)
        await t('lorem','lorem',[],{},lambda r:r['text'].startswith('Lorem ipsum'),**M)
        await t('tarih','tarih',[],{'a':'2026-01-31','b':'2026-03-01'},lambda r:'29 gün' in r['text'] and '1 ay 1 gün' in r['text'],**M)
        await t('parola','parola',[],{},lambda r:len(r['text'].split('\n')[0])==16,**M)
        Q=dict(grp='qr')
        for tool,fl,expect in [('qr-metin',{'text':'Merhaba çğş'},'Merhaba çğş'),('qr-url',{'u':'https://ornek.com'},'https://ornek.com'),('qr-wifi',{'s':'Ev;Ağı','p':'12345678'},r'WIFI:T:WPA;S:Ev\;Ağı;'),('qr-kisi',{'n':'Ali Veli','tel':'555'},'FN:Ali Veli'),('barkod',{'v':'869000000001','f':'EAN13'},'8690000000')]:
            if only and 'qr' not in only: break
            await t(tool,tool,[],fl,lambda r:True,**Q)
            out=[x for x in os.listdir('out') if x.startswith(tool+'__')]
            if out:
                await pg.goto('http://127.0.0.1:8765/index.html#/'); await pg.goto('http://127.0.0.1:8765/index.html#/a/qr-oku')
                await pg.locator('#main input[type=file]').set_input_files('out/'+out[0]); await pg.wait_for_selector('#main textarea, #main .error',timeout=20000)
                v=await pg.evaluate("()=>document.querySelector('#main textarea')?.value||''"); chk(tool+'-okuma',expect in v,v)
        A=dict(grp='av')
        await t('ses-kirp','ses-kirp',['s.wav'],{'a':'1','b':'2'},lambda r:abs(dur(f0(r))-1)<0.2,**A)
        await t('ses-donustur-ogg','ses-donustur',['s.wav'],{'to':'ogg'},lambda r:'vorbis' in probe(f0(r)),**A)
        await t('ses-m4a','ses-donustur',['s.wav'],{'to':'m4a'},lambda r:'aac' in probe(f0(r)),**A)
        await t('ses-birlestir','ses-birlestir',['s.wav','s.wav'],{},lambda r:abs(dur(f0(r))-6)<0.3,**A)
        await t('ses-sikistir','ses-sikistir',['s.wav'],{},lambda r:os.path.getsize(f0(r))<os.path.getsize('in/s.wav'),**A)
        await t('ses-seviye','ses-seviye',['s.wav'],{'mode':'norm'},lambda r:abs(dur(f0(r))-3)<0.3,**A)
        await t('gurultu','gurultu',['s.wav'],{},lambda r:abs(dur(f0(r))-3)<0.3,**A)
        await t('video-kirp','video-kirp',['v.mp4'],{'a':'1','b':'2'},lambda r:abs(dur(f0(r))-1)<0.25,**A)
        await t('video-birlestir','video-birlestir',['v.mp4','v.mp4'],{},lambda r:abs(dur(f0(r))-6)<0.4 and V(f0(r))['width']==1280,**A)
        await t('video-sikistir','video-sikistir',['v.mp4'],{},lambda r:V(f0(r))['height']==240,**A)
        await t('video-webm','video-donustur',['v.mp4'],{'to':'webm'},lambda r:'vp8' in probe(f0(r)),**A)
        await t('video-cozunurluk','video-cozunurluk',['v.mp4'],{'h':'360'},lambda r:V(f0(r))['height']==360,**A)
        await t('video-gif','video-gif',['v.mp4'],{'d':2,'w':200},lambda r:im(r).format=='GIF' and im(r).n_frames>5,**A)
        await t('video-ses','video-ses',['v.mp4'],{},lambda r:'mp3' in probe(f0(r)),**A)
        await t('video-bilgi','video-bilgi',['v.mp4'],{},lambda r:'320x240' in r['text'],**A)
        print('console:',[e[:200] for e in pg.errors if 'Parola' not in e][:6]); print(sum(c for _,c in res),'/',len(res)); await b.close()
asyncio.run(main())
