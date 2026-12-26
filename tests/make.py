import subprocess, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
import docx, openpyxl
import os
F=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','web','vendor','fonts','DejaVuSans.ttf')
pdfmetrics.registerFont(TTFont('D',F))
def pdf(name,n,tag):
    c=canvas.Canvas('in/'+name,pagesize=(595,842))
    for i in range(1,n+1):
        c.setFont('D',28); c.drawString(72,760,f'{tag} sayfa {i} - Şeker çiğdem ığüş'); c.showPage()
    c.save()
pdf('a.pdf',3,'A'); pdf('b.pdf',2,'B')
# belge fotoğrafı: koyu zemin üzerinde eğik kağıt
page=Image.new('RGB',(800,1100),'white'); d=ImageDraw.Draw(page); f=ImageFont.truetype(F,48)
for i,t in enumerate(['FATURA BELGESİ','Toplam tutar 450 TL','İstanbul Şubesi','Teşekkür ederiz']): d.text((70,120+i*140),t,font=f,fill='black')
page.save('in/yazi.png')
src=np.float32([[0,0],[800,0],[800,1100],[0,1100]]); dst=np.float32([[180,140],[1010,210],[940,1420],[110,1330]])
M=cv2.getPerspectiveTransform(src,dst)
ph=cv2.warpPerspective(np.array(page),M,(1200,1600),borderValue=(55,45,40))
Image.fromarray(ph).save('in/foto.jpg',quality=92)
rng=np.random.default_rng(1)
a=np.zeros((600,900,3),np.uint8); a[...,0]=np.linspace(0,255,900); a[...,1]=np.linspace(0,255,600)[:,None]; a[...,2]=rng.integers(0,60,(600,900))
ex=Image.Exif(); ex[0x010F]='TestKamera'; Image.fromarray(a).save('in/resim.jpg',quality=95,exif=ex)
logo=Image.new('RGB',(300,300),'white'); ImageDraw.Draw(logo).ellipse([50,50,250,250],fill='red'); logo.save('in/logo.png')
d=docx.Document(); d.add_heading('Başlık Şğ',1); d.add_paragraph('Türkçe paragraf: çiğ köfte.'); d.save('in/belge.docx')
wb=openpyxl.Workbook(); ws=wb.active; ws.title='Veri'; ws.append(['ad','adet']); ws.append(['çay',3]); ws.append(['=1+1',5]); wb.save('in/tablo.xlsx')
open('in/veri.csv','w').write('ad,adet,kod\nçay,3,007\n"a,b",4,12\n')
def ff(*a): subprocess.run(['ffmpeg','-y','-loglevel','error',*a],check=True)
ff('-f','lavfi','-i','testsrc=size=320x240:rate=15:duration=3','-f','lavfi','-i','sine=frequency=440:duration=3','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest','in/v.mp4')
ff('-f','lavfi','-i','sine=frequency=600:duration=3','in/s.wav')
