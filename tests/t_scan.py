from run import *
import json, base64, io
T=json.load(open('in/scan.json'))
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(locale='tr-TR',viewport={'width':390,'height':844})
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: m.type in('error','warning') and errs.append(m.text))
        await pg.goto('http://127.0.0.1:8765/index.html#/a/tara'); await asyncio.sleep(.5)
        for n,gt in T.items():
            r=await pg.evaluate("""async n=>{const b=await (await fetch(new URL('in/'+n+'.jpg','http://127.0.0.1:8765/'))).blob().catch(()=>null);return b?1:0}""",n) if False else None
            data=base64.b64encode(open(f'in/{n}.jpg','rb').read()).decode()
            r=await pg.evaluate("""async d=>{const blob=await (await fetch('data:image/jpeg;base64,'+d)).blob();const cv=await blobCanvas(blob);const t=performance.now();const q=await findCorners(cv);const t1=performance.now();
                const p=await makePage(cv);const t2=performance.now();
                const url=await new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result);f.readAsDataURL(p.out)});return {q,ms:[t1-t,t2-t1],url}}""",data)
            open(f'out/{n}.jpg','wb').write(base64.b64decode(r['url'].split(',')[1]))
            err=None if not r['q'] else max(((a[0]-c[0])**2+(a[1]-c[1])**2)**.5 for a,c in zip(r['q'],gt))
            print(n,'köşe hatası %:', None if err is None else round(err*100,2),'süre ms',[round(x) for x in r['ms']])
        print(errs[:5]); await b.close()
asyncio.run(main())
