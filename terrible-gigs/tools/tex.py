import numpy as np,sys
from PIL import Image,ImageDraw
L=lambda n:np.asarray(Image.open(f'../tex/{n}_1k.jpg' if 0 else n).convert('RGB').resize((1024,1024))).astype(float)
base=np.asarray(Image.open('www/t/plaster_d.webp').convert('L').resize((1024,1024))).astype(float);lum=(base/np.median(base))[...,None]
y=np.arange(1024)[:,None]/1024
def save(im,n,wains=None):
  a=np.asarray(im).astype(float)
  if wains is not None:
    w=(y>.72)[...,None];g=(np.arange(1024)[None]%128<5)[...,None];a=np.where(w,np.where(np.broadcast_to(g,(1024,1024,1)),np.array(wains)*.55,wains),a);a=np.where(((y>.705)&(y<=.72))[...,None],np.array(wains)*.75,a)
  a=a*np.clip(lum,.6,1.15)**.8;Image.fromarray(np.clip(a,0,255).astype('uint8')).save(f'www/t/{n}_d.webp',quality=84)
def img(c): im=Image.new('RGB',(1024,1024),c);return im,ImageDraw.Draw(im)
# paper1: kitchen, yellow check with cherries
im,d=img((226,206,140))
for i in range(0,1024,64):
  if (i//64)%2==0: d.rectangle((i,0,i+63,1023),fill=(232,216,160))
for i in range(8):
  for j in range(8):
    x=64+i*128+(j%2)*64;yy=40+j*128
    for dx in(0,-1024): d.line((x+dx-12,yy+22,x+dx+4,yy-16),fill=(70,104,58),width=4);d.line((x+dx+14,yy+22,x+dx+4,yy-16),fill=(70,104,58),width=4);d.ellipse((x+dx-25,yy+14,x+dx+1,yy+40),fill=(172,50,42));d.ellipse((x+dx+3,yy+14,x+dx+29,yy+40),fill=(172,50,42))
save(im,'paper1',(214,206,184))
# paper2: damask-ish leaves, moss green
im,d=img((72,92,74))
for i in range(8):
  for j in range(8):
    x=64+i*128;yy=64+j*128+(i%2)*64
    for dy in(0,-1024):
      for k in range(8):
        a=k*np.pi/4;cx=x+np.sin(a)*26;cy=yy+dy+np.cos(a)*26;r=13 if k%2 else 18;d.ellipse((cx-r*.6,cy-r*.6,cx+r*.6,cy+r*.6),fill=(104,124,92))
      d.ellipse((x-9,yy+dy-9,x+9,yy+dy+9),fill=(186,160,92))
save(im,'paper2',(112,70,44))
# paper3: office, tired blue-grey stripe
im,d=img((138,156,160))
for i in range(0,1024,32): d.rectangle((i,0,i+5,1023),fill=(150,168,170))
save(im,'paper3',(96,112,118))
import shutil
for p in('paper1','paper2','paper3'):
  for q in'na': shutil.copy(f'www/t/wall_{q}.webp',f'www/t/{p}_{q}.webp')
