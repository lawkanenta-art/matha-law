# First-person gloved hands: signed-distance sculpt -> marching cubes. Output: header JSON, pos, nrm, col, idx
import numpy as np,json,struct
from skimage.measure import marching_cubes
h=.0052
def cap(P,a,b,ra,rb):
  a=np.array(a);b=np.array(b);d=b-a;t=np.clip(((P-a)@d)/(d@d),0,1);return np.linalg.norm(P-a-t[...,None]*d,axis=-1)-(ra+(rb-ra)*t)
def smin(a,b,k): q=np.clip(.5+.5*(b-a)/k,0,1);return b*(1-q)+a*q-k*q*(1-q)
def sdf(P,curl,spread):
  q=np.abs(P-np.array([0,0,-.045]))-np.array([.031,.006,.036]);d=np.linalg.norm(np.maximum(q,0),axis=-1)+np.minimum(q.max(-1),0)-.0115
  d=smin(d,cap(P,(0,0,-.01),(0,-.003,.09),.025,.029),.02)
  for i in range(4):
    p=np.array([-.0325+i*.0215,-.001,-.088+abs(i-1.2)*.004]);a=0;f=None
    for L,r0,r1,c in((.041,.0112,.0104,curl[0]),(.027,.0104,.0098,curl[1]),(.022,.0098,.0086,curl[2])):
      a+=c*(1+.12*i);e=p+L*np.array([(i-1.4)*spread,-np.sin(a),-np.cos(a)]);s=cap(P,p,e,r0,r1);f=s if f is None else np.minimum(f,s);f=f;p=e
    d=smin(d,f,.007)
  t=smin(cap(P,(-.026,-.006,-.012),(-.056,-.018,-.044),.0155,.0125),cap(P,(-.056,-.018,-.044),(-.050-.01*(curl[0]<.6),-.03,-.074),.0125,.0095),.006);return smin(d,t,.012)
def sleeve(P):
  z=P[...,2];r=np.hypot(P[...,0],P[...,1]*1.08+.004);return np.maximum(np.abs(r-(.036+.05*np.clip(z-.05,0,1)+.0012*np.sin(z*330)+.0022*np.sin(z*47+P[...,0]*30)))-.004,.055-z)
for name,curl,spread in(('handR',(.28,.5,.4),.05),('handL',(.95,1.15,.7),.0)):
  xs=[np.arange(-.095,.095,h),np.arange(-.11,.09,h),np.arange(-.2,.42,h)];G=np.stack(np.meshgrid(*xs,indexing='ij'),-1)
  f=np.minimum(sdf(G,curl,spread),sleeve(G));f[:,:,-1]=1;v,t,n,_=marching_cubes(f,0,spacing=(h,)*3);v=v+[x[0] for x in xs];t=t[:,::-1] if False else t
  e=1e-3;F=lambda p:np.minimum(sdf(p,curl,spread),sleeve(p));n=np.stack([F(v+np.eye(3)[i]*e)-F(v-np.eye(3)[i]*e) for i in range(3)],-1);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
  fn=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]])
  if (fn*n[t[:,0]]).sum()<0:t=t[:,::-1]
  ao=np.clip(F(v+n*.012)/.012,0,1)*.6+.4;is_s=sleeve(v)<sdf(v,curl,spread);c=np.where(is_s[:,None],[.05,.075,.085],[.2,.092,.038])*ao[:,None]
  rng=np.sin(v[:,0]*310)*np.sin(v[:,2]*270+v[:,1]*190);c*=(1+.16*rng)[:,None];c=np.where((is_s&(np.sin(v[:,2]*660)>.2))[:,None],c*.72,c);kn=(~is_s)&(v[:,2]<-.085);c=np.where(kn[:,None],c*.9,c)
  c=c.astype('f4');H=json.dumps({'n':len(v),'t':len(t)}).encode();H+=b' '*(-len(H)%4);open(f'www/m/{name}.bin','wb').write(struct.pack('<I',len(H))+H+v.astype('<f4').tobytes()+n.astype('<f4').tobytes()+c.tobytes()+t.astype('<u4').tobytes());print(name,len(v),len(t))
