from run import *
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(locale='tr-TR',viewport={'width':390,'height':844},device_scale_factor=2)
        B='http://127.0.0.1:8765/index.html'
        async def go(h): await pg.goto(B+'#/x'); await pg.goto(B+h); await asyncio.sleep(0.7)
        async def shot(n): await pg.screenshot(path=f'shots/{n}.png')
        await go('#/'); await shot('1-Ana-sayfa')
        await go('#/k/pdf'); await shot('2-PDF-araclari')
        await go('#/a/pdf-birlestir'); await pg.locator('#main input[type=file]').set_input_files(['in/a.pdf','in/b.pdf']); await pg.wait_for_selector('.pg'); await asyncio.sleep(1); await pg.locator('button.go').click(); await pg.wait_for_selector('.results'); await asyncio.sleep(.5); await shot('3-PDF-birlestirme-sonucu')
        await go('#/a/tara'); await pg.locator('#main .drop input').set_input_files('in/s_wood.jpg'); await pg.wait_for_selector('.review',timeout=30000); await asyncio.sleep(0.8); await shot('4-Belge-tarama'); await pg.get_by_role('button',name='Bitti').click(); await asyncio.sleep(0.5)
        await go('#/a/tasarim'); await shot('5-Tasarim-editoru')
        await go('#/a/video-sikistir'); await shot('6-Video-sikistirma')
        await go('#/a/qr-wifi'); await pg.fill('[data-key=s]','Ev'); await pg.fill('[data-key=p]','ornek1234'); await pg.locator('button.go').click(); await pg.wait_for_selector('.results'); await pg.locator('.results').scroll_into_view_if_needed(); await pg.evaluate("()=>window.scrollTo(0,9999)"); await shot('7-WiFi-QR')
        await go('#/a/pdf-duzenle'); await pg.locator('input[type=file]').set_input_files('in/a.pdf'); await pg.wait_for_selector('.pg'); await asyncio.sleep(1); await pg.locator('.pg-body').nth(1).click(); await asyncio.sleep(.3); await shot('9-PDF-duzenleyici')
        await go('#/a/gorsel-isaretle'); await pg.locator('input[type=file]').set_input_files('in/yazi.png'); await pg.wait_for_selector('canvas.markup:not([hidden])')
        await pg.select_option('#main select','black'); el=pg.locator('canvas.markup'); bx=await el.bounding_box()
        await pg.mouse.move(bx['x']+bx['width']*.07,bx['y']+bx['height']*.22); await pg.mouse.down(); await pg.mouse.move(bx['x']+bx['width']*.65,bx['y']+bx['height']*.28,steps=5); await pg.mouse.up()
        await shot('10-Isaretle-karart')
        await go('#/ayarlar'); await pg.select_option('#main select >> nth=1','dark'); await go('#/'); await shot('8-Koyu-tema')
        await go('#/ayarlar'); await pg.select_option('#main select >> nth=1','auto'); await go('#/'); await pg.locator('.start input').set_input_files('in/a.pdf'); await pg.wait_for_selector('.filelist'); await asyncio.sleep(.4); await shot('11-Dosyayla-basla')
        en=await b.new_page(locale='en-US',viewport={'width':390,'height':844},device_scale_factor=2); await en.goto(B+'#/'); await asyncio.sleep(.7); await en.screenshot(path='shots/12-English.png')
        await b.close()
asyncio.run(main())
