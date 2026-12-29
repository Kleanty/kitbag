"""Zor koşullu belge fotoğrafları üretir; gerçek köşeler in/scan.json'a yazılır."""
import json, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
random.seed(3); rng=np.random.default_rng(3)
F=lambda s,b=False: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf'%('-Bold' if b else ''),s)
def doc():
    d=Image.new('RGB',(1000,1400),(250,250,248)); g=ImageDraw.Draw(d)
    g.text((60,40),'FATURA No: 2026-1187',font=F(52,1),fill=(20,20,20))
    g.rectangle((60,130,940,200),fill=(40,80,150)); g.text((80,145),'MAVİ ŞERİT İÇİNDE BEYAZ YAZI',font=F(32,1),fill='white')
    for i,(t,c) in enumerate([('Koyu siyah satır: İstanbul şubesi 450 TL',(25,25,25)),('Gri satır: ödeme otuz gün içinde yapılır',(120,120,120)),('Soluk kurşun kalem notu: aranacak',(170,170,170)),('Çok soluk yazı: seri no 88-AB-412',(195,195,195)),('Mavi tükenmez: teslim alındı',(60,70,170)),('Kırmızı damga: ÖDENDİ',(190,40,50))]):
        g.text((60,240+i*70),t,font=F(34),fill=c)
    g.rectangle((60,680,940,740),fill=(255,240,120)); g.text((70,690),'Fosforlu kalemle işaretli satır',font=F(34),fill=(20,20,20))
    g.rectangle((60,780,940,850),fill=(210,210,210)); g.text((70,795),'Gri dolgulu tablo başlığı      Tutar',font=F(34,1),fill=(20,20,20))
    for y in range(850,1100,60): g.line((60,y,940,y),fill=(150,150,150),width=2); g.text((70,y+12),'Kalem açıklaması .......... 120,00',font=F(28),fill=(40,40,40))
    g.rectangle((60,1130,420,1340),fill=(45,45,48)); g.ellipse((140,1160,300,1320),fill=(200,120,60))
    g.text((470,1300),'En alttaki küçük yazı: sayfa 1/1',font=F(24),fill=(70,70,70))
    return d
def coeffs(src,dst):
    A=[];b=[]
    for (x,y),(u,v) in zip(dst,src):
        A+=[[x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]]; b+=[u,v]
    return np.linalg.solve(np.array(A,float),np.array(b,float))
def photo(name,bg,quad,shadow,tint,W=1500,H=2000):
    if bg=='wood':
        a=np.zeros((H,W,3))+[140,100,65]; a+=(np.sin(np.arange(W)/17)*14+rng.normal(0,4,W))[None,:,None]
    elif bg=='dark': a=np.zeros((H,W,3))+[45,42,40]+rng.normal(0,5,(H,W,1))
    elif bg=='light': a=np.zeros((H,W,3))+[196,192,185]+rng.normal(0,4,(H,W,1))
    else:
        a=np.zeros((H,W,3))+[90,110,100]+rng.normal(0,6,(H,W,1))
    back=Image.fromarray(a.clip(0,255).astype('uint8'))
    d=doc(); c=coeffs([(0,0),(1000,0),(1000,1400),(0,1400)],quad)
    w=d.transform((W,H),Image.PERSPECTIVE,c,Image.BICUBIC); m=Image.new('L',d.size,255).transform((W,H),Image.PERSPECTIVE,c,Image.BICUBIC)
    back.paste(w,(0,0),m)
    a=np.array(back.filter(ImageFilter.GaussianBlur(0.8)),float)
    yy,xx=np.mgrid[0:H,0:W]
    if shadow=='grad': a*=(1.02-0.55*(xx/W*0.6+yy/H*0.4))[...,None]
    elif shadow=='hard': a*=np.where(xx*0.9+yy>1700,0.62,1.0)[...,None]
    elif shadow=='dim': a*=0.55
    a*=np.array(tint)[None,None,:]; a+=rng.normal(0,3,a.shape)
    Image.fromarray(a.clip(0,255).astype('uint8')).save('in/'+name+'.jpg',quality=90)
    return [[x/W,y/H] for x,y in quad]
T={}
T['s_wood']=photo('s_wood','wood',[(230,260),(1290,300),(1340,1760),(170,1720)],'grad',(1,0.96,0.86))
T['s_dark']=photo('s_dark','dark',[(330,200),(1180,330),(1270,1700),(190,1610)],'hard',(1,1,1))
T['s_light']=photo('s_light','light',[(210,230),(1270,210),(1300,1750),(200,1730)],'grad',(1,0.98,0.95))
T['s_dim']=photo('s_dim','green',[(400,420),(1150,300),(1350,1500),(380,1780)],'dim',(1,0.9,0.75))
json.dump(T,open('in/scan.json','w'))
# sahte kamera için kısa y4m video
def y4m(src,dst,W=960,H=1280,frames=10):
    a=np.array(Image.open(src).convert('YCbCr').resize((W,H)))
    f=b'FRAME\n'+a[...,0].tobytes()+a[::2,::2,1].tobytes()+a[::2,::2,2].tobytes()
    open(dst,'wb').write(b'YUV4MPEG2 W%d H%d F10:1 Ip A1:1 C420jpeg\n'%(W,H)+f*frames)
y4m('in/s_wood.jpg','in/cam.y4m')
