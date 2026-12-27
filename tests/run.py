import asyncio, json, sys, base64, os, functools, threading, http.server
from playwright.async_api import async_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8765),functools.partial(Q,directory=os.path.join(ROOT,'web')))
threading.Thread(target=srv.serve_forever,daemon=True).start()
I=os.path.abspath('in')+'/'
async def run(page, tool, files=(), fields={}, pre=None, timeout=180000):
    await page.goto('http://127.0.0.1:8765/index.html#/'); await page.goto('http://127.0.0.1:8765/index.html#/a/'+tool)
    await page.evaluate("""()=>{ if(!window.__h){window.__h=1; const o=window.outputView; window.outputView=(r)=>{window.__last=r; return o(r)}} window.__last=null }""")
    if files: await page.locator('#main input[type=file]').first.set_input_files([I+f if not f.startswith('/') else f for f in files])
    for k,v in fields.items():
        el=page.locator(f'#main [data-key="{k}"]')
        t=await el.evaluate("e=>e.tagName+':'+e.type")
        if t.startswith('SELECT'): await el.select_option(v)
        elif t.endswith('checkbox'): await el.set_checked(v)
        elif t.endswith('range') or t.endswith('color'): await el.evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))}",str(v))
        else: await el.fill(str(v))
    if pre: await pre(page)
    await page.locator('#main button.go').first.click()
    for _ in range(int(timeout/200)):
        if await page.evaluate("()=>!!(window.__last || document.querySelector('#main .error'))"): break
        await asyncio.sleep(0.2)
    else: return {'err':'ZAMAN AŞIMI: '+str(page.errors[-4:])}
    err=await page.evaluate("document.querySelector('#main .error')?.textContent||null")
    if err: return {'err':err}
    r=await page.evaluate("""async()=>{const r=window.__last; const fs=[]; for(const f of (r.files||[])){const u=await new Promise(o=>{const x=new FileReader();x.onload=()=>o(x.result);x.readAsDataURL(f.blob)}); fs.push([f.name,u.slice(u.indexOf(',')+1)])} return {text:r.text??null,note:r.note||'',files:fs,html:r.html?r.html.textContent:null}}""")
    paths=[]
    for n,b in r['files']:
        p=f'out/{tool}__{n}'; open(p,'wb').write(base64.b64decode(b)); paths.append(p)
    r['files']=paths
    return r
async def boot(p):
    b=await p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
    page=await b.new_page(locale='tr-TR',viewport={'width':390,'height':844})
    page.errors=[]
    page.on('console',lambda m: page.errors.append(m.text) if m.type=='error' else None)
    page.on('pageerror',lambda e: page.errors.append(str(e)))
    return b,page
