from run import *
async def main():
    async with async_playwright() as p:
        b,pg=await boot(p); U='http://localhost:8765/index.html'
        await pg.goto(U); await pg.evaluate("()=>navigator.serviceWorker.register('sw.js').then(()=>navigator.serviceWorker.ready)"); await asyncio.sleep(1.5); await pg.reload()
        async def merge():
            await pg.goto(U+'#/a/pdf-birlestir'); await pg.locator('#main input[type=file]').set_input_files(['in/a.pdf','in/b.pdf']); await pg.locator('#main button.go').click(); await pg.wait_for_selector('#main .results, #main .error'); return await pg.locator('#main .results').count()
        a=await merge(); await pg.context.set_offline(True); srv.shutdown(); await pg.reload(); c=await merge(); print('web çevrimiçi',a,'çevrimdışı',c,pg.errors[:3]); await b.close()
asyncio.run(main())
