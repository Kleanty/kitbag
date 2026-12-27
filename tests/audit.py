from run import *
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); os.makedirs('audit',exist_ok=True)
        for name,w,hh,scheme in [('phone',360,740,'light'),('dark',360,740,'dark'),('desk',1366,800,'light')]:
            pg=await b.new_page(locale='tr-TR',viewport={'width':w,'height':hh},color_scheme=scheme)
            await pg.goto('http://127.0.0.1:8765/index.html'); ids=await pg.evaluate('()=>TOOLS.map(t=>t.id)')
            issues={}
            for i in ids:
                await pg.goto('http://127.0.0.1:8765/index.html#/x'); await pg.goto('http://127.0.0.1:8765/index.html#/a/'+i); await asyncio.sleep(0.15)
                r=await pg.evaluate("""()=>{const o=[];if(document.documentElement.scrollWidth>innerWidth)o.push('taşma '+document.documentElement.scrollWidth);
                 for(const e of document.querySelectorAll('#main input:not([type=file]):not([type=checkbox]),#main select,#main textarea')){if(!e.closest('label')&&!e.getAttribute('aria-label'))o.push('etiketsiz '+e.tagName+' '+e.type)}
                 for(const e of document.querySelectorAll('#main button')){const r=e.getBoundingClientRect();if(r.width&&(r.height<36||r.width<36))o.push('küçük buton '+e.textContent)}
                 return o}""")
                if r: issues[i]=r
                if name!='desk' or i in ('pdf-birlestir','tasarim','hesap'): await pg.screenshot(path=f'audit/{name}-{i}.png')
            print(name,len(ids),json.dumps(issues,ensure_ascii=False)[:1500]); await pg.close()
        await b.close()
asyncio.run(main())
