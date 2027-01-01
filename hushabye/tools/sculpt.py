import numpy as np, json
from skimage.measure import marching_cubes
B=json.load(open('bones.json'));N=B['bones'];P={n:np.array(p) for n,p in zip(N,B['bind'])};ix={n:i for i,n in enumerate(N)}
f=lambda s:next(n for n in N if n.startswith(s+'_'))
prims=[] # (bone, fn)
def ell(b,c,r): c=np.array(c);r=np.array(r);prims.append((ix[f(b)],lambda p:(lambda k0,k1:k0*(k0-1)/np.maximum(k1,1e-6))(np.linalg.norm((p-c)/r,axis=-1),np.linalg.norm((p-c)/(r*r),axis=-1))))
def cap(b,a,c,r0,r1):
  a=np.array(a,float);c=np.array(c,float);d=c-a;L=d@d
  def g(p):
    t=np.clip(((p-a)@d)/L,0,1);return np.linalg.norm(p-a-t[...,None]*d,axis=-1)-(r0+(r1-r0)*t)
  prims.append((ix[f(b)],g))
ell('Bone',(0,2.66,.16),(.2,.17,.165));ell('Bone001',(0,2.86,.17),(.245,.24,.215));ell('Bone003',(0,3.08,.13),(.22,.2,.175));ell('Bone002',(0,3.32,.12),(.19,.15,.135))
cap('Bone004',(0,3.42,.11),(0,3.62,.13),.105,.11);ell('Bone006',(0,3.9,.17),(.325,.275,.265));ell('Bone006',(0,3.79,.33),(.215,.145,.13));ell('Bone006',(.17,3.8,.28),(.12,.11,.12));ell('Bone006',(-.17,3.8,.28),(.12,.11,.12))
for s,S in((1,'L'),(-1,'R')):
  q=lambda n:P[f(n+'.'+S if 0 else n+S)]
  cap('Bone009'+S,q('Bone009'),q('Bone010'),.1,.105);cap('Bone010'+S,q('Bone010'),q('Bone011'),.098,.078);cap('Bone011'+S,q('Bone011'),q('Bone017'),.078,.07)
  h=q('Bone017');ell('Bone017'+S,h+np.array([s*.045,-.005,.01]),(.1,.062,.085))
  for a,b,c,e in(('Bone025','Bone026','Bone027',0),('Bone028','Bone029','Bone030',0),('Bone031','Bone032','Bone033',0),('Bone034','Bone035','Bone036',0)):
    A,C,D=q(a),q(b),q(c);sp=np.array([0,0,(A[2]-h[2]-.01)*1.0]);A=A+sp;C=C+sp*1.5+np.array([s*.035,0,0]);D=D+sp*1.8+np.array([s*.075,-.02,0]);cap(a+S,h+sp*.6,A,.036,.033);cap(b+S,A,C,.033,.03);cap(c+S,C,D,.03,.019)
  A,C,D=q('Bone022'),q('Bone023'),q('Bone024');cap('Bone022'+S,h,C,.036,.033);cap('Bone024'+S,C,D+np.array([0,-.01,.05]),.033,.021)
  cap('Bone013'+S,q('Bone013'),q('Bone014'),.125,.092);cap('Bone014'+S,q('Bone014'),q('Bone015')+np.array([0,.06,0]),.092,.078)
  ell('Bone015'+S,q('Bone015')+np.array([0,.01,.06]),(.105,.085,.14));ell('Bone016'+S,q('Bone016')+np.array([0,.035,.02]),(.115,.075,.14))
import sys
h=float(sys.argv[1]) if len(sys.argv)>1 else .0195;lo=np.array([-1.3,1.36,-.3]);hi=np.array([1.3,4.28,.72]);ax=[np.arange(lo[i],hi[i],h) for i in range(3)]
G=np.stack(np.meshgrid(*ax,indexing='ij'),-1).astype(np.float32)
smin=lambda a,b,k:(lambda q:np.minimum(a,b)-q*q*k*.25)(np.maximum(k-abs(a-b),0)/k)
def body(p):
  d=np.full(p.shape[:-1],9.)
  for b,g in prims: 
    n=N[b];k=.03 if any(n.startswith('Bone0'+x) for x in('17','2','30','31','32','33','34','35','36')) else .075
    d=smin(d,g(p),k)
  return d
def smile(p): # wide crescent cut
  x,y,z=p[...,0],p[...,1],p[...,2];c=3.715+1.35*x*x;w=.047*np.clip(1-(x/.255)**4,0,1)+.0;return np.maximum(np.maximum(abs(y-c)-w,abs(x)-.25),.2-z)
def full(p): return np.maximum(body(p),-smile(p))
V=full(G);v,t,_,_=marching_cubes(V,0,spacing=(h,)*3);v=v+lo
e=.006;nr=np.stack([full(v+np.eye(3)[i]*e)-full(v-np.eye(3)[i]*e) for i in range(3)],-1);nr/=np.linalg.norm(nr,axis=1,keepdims=True)+1e-9
t=t[:,::-1];fn=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]);
if (fn*nr[t[:,0]]).sum(1).mean()<0: t=t[:,::-1]
D=np.stack([g(v) for _,g in prims],1);bi=np.array([b for b,_ in prims]);w=np.exp(-np.maximum(D-D.min(1,keepdims=True),0)/.022)
# collapse prims per bone
W=np.zeros((len(v),len(N)));np.add.at(W.T,bi,w.T);top=np.argsort(-W,1)[:,:4];tw=np.take_along_axis(W,top,1);tw/=tw.sum(1,keepdims=True)
# colours (linear)
rs=np.random.default_rng(1);wob=lambda q,s:np.sin(q[:,0]*s+1)*np.sin(q[:,1]*s*1.1+2)*np.sin(q[:,2]*s*.9+.5)
c=np.tile([.085,.125,.062],(len(v),1));cream=np.array([.52,.44,.31])
x,y,z=v.T
belly=(((x/.17)**2+((y-2.9)/.27)**2)<1)&(z>.2);muz=(((x/.27)**2+((y-3.765)/.125)**2)<1)&(z>.3);c[belly|muz]=cream
och=((x>.3)&(x<.84)&(y>3.1)&(z<.4))|((x<-.06)&(y<2.5)&(y>1.78))|((x>.03)&(x<.3)&(y>4.0)&(z<.2));c[och&~(belly|muz)]=[.34,.19,.06]
seam=np.zeros(len(v),bool)
hb={ix[n] for n in N if any(n.startswith('Bone0%d'%k) for k in [17]+list(range(22,37)) if k not in(37,))};hand=np.array([top[i,0] in hb for i in range(len(v))]);c[hand]=c[hand]*.5+cream*.5
tips=hand&(abs(x)>1.09);c[tips]=[.02,.015,.015]
g=.78+.34*wob(v,9)+.12*wob(v,31);c*=np.clip(g,.35,1.25)[:,None]
dirt=np.clip((1.9-y)/.45,0,1)*.6;c=c*(1-dirt)[:,None]+np.array([.035,.026,.018])*dirt[:,None]
blood=np.clip(1-(abs(y-(3.66+1.3*x*x)))/.12,0,1)*(z>.25)*np.clip(.6+1.2*wob(v,23),0,1);blood=np.maximum(blood,np.where(hand,np.clip(.35+1.4*wob(v,17),0,.9),0));blood=np.maximum(blood,np.clip(1-abs(x)/.07,0,1)*np.clip(1-(3.6-y)/.55,0,1)*(z>.2)*(y<3.62)*.75)
c=c*(1-blood)[:,None]+np.array([.085,.006,.005])*blood[:,None]
inner=(smile(v)>-.012)&(smile(v)<.012)&(body(v)<-.014);c[inner]=[.05,.004,.004]
fur=np.where(inner,0,1.)*np.where(hand,.35,1.)*np.where(tips,0,1);fur*=np.where(np.any([abs(smile(v))<.02],0),.25,1)
for ex in(.125,-.125): fur=np.where((np.hypot(x-ex,y-3.965)<.069)&(z>.2),0,fur)
fur=np.where((np.hypot(x/1.25,y-3.845)<.05)&(z>.3),0,fur)
# teeth anchors on surface
def surf(x0,y0):
  z0=.72
  for _ in range(80):
    d=body(np.array([[x0,y0,z0]]))[0]
    if d<.0005:break
    z0-=d*.8
  return z0
teeth=[]
for u,wd in((1,12),(-1,11)):
  for i in range(wd):
    x0=(i-(wd-1)/2)*.0355;cy=3.715+1.35*x0*x0;k=.047*max(0,1-(x0/.255)**4);teeth.append([x0,cy+u*(k-.006),surf(x0,cy)-.035,u,k])
zipp=[]
for u in(1,-1):
  for i in range(27):
    x0=(i-13)*.0185;cy=3.715+1.35*x0*x0;k=.047*max(0,1-(x0/.255)**4)+.009;zipp.append([x0,cy+u*k,surf(x0,cy+u*k)])
eyes=[[s*.125,3.965,surf(s*.125,3.965)] for s in(1,-1)]
mw=B['meshWorld'];s=mw[0];T0=np.array(mw[12:15]);L=(v-T0)/s
hd={'n':len(v),'t':len(t),'s':s,'T':T0.tolist(),'teeth':teeth,'zip':zipp,'eyes':eyes,'nose':[0,3.845,surf(0,3.845)],'head':P[f('Bone006')].tolist()}
j=json.dumps(hd).encode();j+=b' '*((-len(j))%4)
open(sys.argv[2] if len(sys.argv)>2 else 'www/m/hush.bin','wb').write(np.uint32([len(j)]).tobytes()+j+L.astype('<f4').tobytes()+nr.astype('<f4').tobytes()+np.c_[np.clip(c,0,1),fur].astype('<f4').tobytes()+tw.astype('<f4').tobytes()+top.astype('<u2').tobytes()+t.astype('<u4').tobytes())
print(len(v),len(t),hd['eyes'],hd['nose'],teeth[6])
