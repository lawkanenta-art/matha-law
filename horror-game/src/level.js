import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export const C=1.5,W=24,H=16,RH=3,DH=2.35;
const MAP=`AAAAABBBBBCCCCDDDDDEEEEE
AAAAABBBBBCCCCDDDDDEEEEE
AAAAABBBBBCCCCDDDDDEEEEE
AAAAABBBBBCCCCDDDDDEEEEE
........................
........................
FFFF..GGGGGHHHHHII..JJJJ
FFFF..GGGGGHHHHHII..JJJJ
FFFF..GGGGGHHHHHII..JJJJ
FFFF..GGGGGHHHHHII..JJJJ
........................
........................
KKKKKLLLLLL..MMMMNNNNNNN
KKKKKLLLLLL..MMMMNNNNNNN
KKKKKLLLLLL..MMMMNNNNNNN
KKKKKLLLLLL..MMMMNNNNNNN`.split('\n');
export const region=(x,y)=>x<0||y<0||x>=W||y>=H?'#':MAP[y][x];
export const regionAt=(x,z)=>region(Math.floor(x/C),Math.floor(z/C));
const STYLE={'.':['paint','floor'],A:['paint','check'],B:['paint','check'],C:['tile','floor'],D:['plaster','floor'],E:['plaster','floor'],F:['plaster','check'],G:['tile','floor'],H:['tile','floor'],I:['plaster','floor'],J:['paint','check'],K:['paint','check'],L:['paint','check'],M:['plaster','floor'],N:['tile','check']};
export const NAMES={A:'Ward 1',B:'Ward 2',C:'Surgery',D:'Storage',E:'Electrical room',F:'Records office',G:'Morgue',H:'Wash room',I:'Closet',J:'Ward 3',K:'Ward 4',L:'Day room',M:'Staff room',N:'Operating theatre','.':'Corridor'};
// doors: [o, cellA, line, open?]  h: wall along x at row line; v: wall along z at column line
const DOORS=[['h',2,4,0],['h',8,4,1],['h',11,4,0],['h',17,4,0],['h',21,4,0],['v',2,14,1],['v',7,4,0],['v',8,6,0],['v',7,11,1],['h',13,10,0],['v',7,18,0],['v',8,20,0],['h',3,12,0],['v',14,5,1],['h',8,12,1],['v',13,13,0],['h',20,12,0],['v',14,17,0],['h',11,16,2],['h',12,16,2]];
const isDoor=(o,a,l)=>DOORS.some(d=>d[0]==o&&d[1]==a&&d[2]==l);

function grid(us,vs,fn){ // fn(u,v)->[x,y,z,nx,ny,nz,U,V,ao]
  const p=[],n=[],t=[],c=[],ix=[];
  for(const v of vs)for(const u of us){const r=fn(u,v);p.push(r[0],r[1],r[2]);n.push(r[3],r[4],r[5]);t.push(r[6],r[7]);const a=r[8];c.push(a,a,a)}
  const w=us.length;for(let j=0;j<vs.length-1;j++)for(let i=0;i<w-1;i++){const a=j*w+i;ix.push(a,a+1,a+w,a+1,a+w+1,a+w)}
  // orient triangles to match the normal
  const A=new T.Vector3(p[3*ix[0]],p[3*ix[0]+1],p[3*ix[0]+2]),B=new T.Vector3(p[3*ix[1]],p[3*ix[1]+1],p[3*ix[1]+2]),D=new T.Vector3(p[3*ix[2]],p[3*ix[2]+1],p[3*ix[2]+2]);
  if(B.sub(A).cross(D.sub(A)).dot(new T.Vector3(n[0],n[1],n[2]))<0)for(let i=0;i<ix.length;i+=3){const q=ix[i+1];ix[i+1]=ix[i+2];ix[i+2]=q}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('uv',new T.Float32BufferAttribute(t,2));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(ix);return g}

export function buildLevel(scene,mats,models,rng){
  const L={rects:[],doors:[],lockers:[],lamps:[],desks:[],group:new T.Group()};scene.add(L.group);
  const geo={};const add=(m,g)=>(geo[m]??=[]).push(g);
  const UV={paint:3,plaster:3,tile:2,floor:2.4,check:2.6};
  const edges=[];
  for(let l=0;l<=H;l++)for(let a=0;a<W;a++)if(region(a,l-1)!=region(a,l))edges.push(['h',a,l]);
  for(let l=0;l<=W;l++)for(let a=0;a<H;a++)if(region(l-1,a)!=region(l,a))edges.push(['v',a,l]);
  for(const [o,a,l] of edges){const door=isDoor(o,a,l);
    if(!door)L.rects.push(o=='h'?{x0:a*C-.1,x1:(a+1)*C+.1,z0:l*C-.1,z1:l*C+.1,w:1}:{z0:a*C-.1,z1:(a+1)*C+.1,x0:l*C-.1,x1:l*C+.1,w:1});
    for(const s of [-1,1]){
      const cell=(i,k)=>o=='h'?region(i,k<0?l-1:l):region(k<0?l-1:l,i);
      const r=cell(a,s);if(r=='#')continue;
      const mat=STYLE[r][0],q=UV[mat];
      const end=d=>{const n1=cell(a+d,s),n2=cell(a+d,-s);return n1!=r?'in':(n1==n2?'out':'flat')};
      const e0=end(-1),e1=end(1),u0=a*C-(e0=='out'?.1:0),u1=(a+1)*C+(e1=='out'?.1:0);
      const us=[u0,a*C+.1,a*C+.4,a*C+1.1,a*C+1.4,u1],vs=door?[DH,2.7,RH]:[0,.12,.45,1.2,2.3,2.75,RH];
      const ao=(u,y)=>{let k=1;k*=.38+.62*Math.min(1,y/.45);k*=.5+.5*Math.min(1,(RH-y)/.6);if(e0=='in')k*=.45+.55*Math.min(1,Math.max(0,u-a*C-.1)/.4);if(e1=='in')k*=.45+.55*Math.min(1,Math.max(0,(a+1)*C-.1-u)/.4);return k};
      add(mat,grid(us,vs,(u,y)=>o=='h'?[u,y,l*C+s*.1,0,0,s,u*s/q,y/q,ao(u,y)]:[l*C+s*.1,y,u,s,0,0,-u*s/q,y/q,ao(u,y)]));
      if(!door)add('trim',grid([u0,u1],[0,.13],(u,y)=>o=='h'?[u,y,l*C+s*.118,0,0,s,u,y,.5+y*2]:[l*C+s*.118,y,u,s,0,0,u,y,.5+y*2])),
        add('trim',grid([u0,u1],[0,.018],(u,t)=>o=='h'?[u,.13,l*C+s*(.1+t),0,1,0,u,t,.8]:[l*C+s*(.1+t),.13,u,0,1,0,u,t,.8]));
    }}
  const wallNear=(x,z)=>{let m=9;for(const r of L.rects){if(!r.w)continue;const dx=Math.max(r.x0-x,0,x-r.x1),dz=Math.max(r.z0-z,0,z-r.z1);m=Math.min(m,Math.hypot(dx,dz))}return m};
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const r=region(x,y),f=STYLE[r][1],us=[0,.1,.5,1,1.4,1.5];
    const ao=(X,Z)=>.35+.65*Math.min(1,wallNear(X,Z)/.5);
    add(f,grid(us,us,(u,v)=>{const X=x*C+u,Z=y*C+v;return[X,0,Z,0,1,0,X/UV[f],Z/UV[f],ao(X,Z)]}));
    add('ceil',grid(us,us,(u,v)=>{const X=x*C+u,Z=y*C+v;return[X,RH,Z,0,-1,0,X/3,Z/3,ao(X,Z)*.8]}))}
  // pipes along corridors
  const pipe=(x0,z0,x1,z1,y,r)=>{const len=Math.hypot(x1-x0,z1-z0);const g=new T.CylinderGeometry(r,r,len,10,1,true);const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i),uv.getY(i)*len);if(x1!=x0)g.rotateZ(Math.PI/2);else g.rotateX(Math.PI/2);g.translate((x0+x1)/2,y,(z0+z1)/2);const c=new Float32Array(g.attributes.position.count*3).fill(.75);g.setAttribute('color',new T.BufferAttribute(c,3));add('rust',g);
    for(let d=.8;d<len;d+=3){const b=new T.CylinderGeometry(r*1.35,r*1.35,.07,10);if(x1!=x0)b.rotateZ(Math.PI/2);else b.rotateX(Math.PI/2);b.translate(x1!=x0?x0+d:x0,y,x1!=x0?z0:z0+d);b.setAttribute('color',new T.BufferAttribute(new Float32Array(b.attributes.position.count*3).fill(.5),3));add('rust',b)}};
  pipe(.1,6.3,35.9,6.3,2.84,.07);pipe(.1,6.52,35.9,6.52,2.88,.045);pipe(.1,17.7,35.9,17.7,2.84,.07);pipe(6.3,8.9,6.3,15.1,2.84,.06);pipe(29.7,8.9,29.7,15.1,2.84,.06);pipe(16.8,18,16.8,23.9,2.86,.06);
  for(const k in geo){const m=new T.Mesh(mergeGeometries(geo[k]),mats[k]);m.receiveShadow=true;m.castShadow=!['floor','check','ceil','trim'].includes(k);m.matrixAutoUpdate=false;L.group.add(m)}

  const rect=(x,z,w,d,h)=>{const r={x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,h};L.rects.push(r);return r};
  const put=(n,x,z,ry=0,sh=true)=>{const o=models[n].clone(true);o.position.set(x,o.position.y,z);o.rotation.y=ry;o.traverse(m=>{if(m.isMesh){m.castShadow=sh;m.receiveShadow=true}});L.group.add(o);return o};
  const prop=(n,x,z,ry,w,d,h=1)=>{const s=Math.abs(Math.sin(ry))>.7;rect(x,z,s?d:w,s?w:d,h);return put(n,x,z,ry)};
  // doors
  for(const [o,a,l,st] of DOORS){const d={o,a,l,open:st==1?1:0,ang:st==1?1:0,vel:0,exit:st==2,x:o=='h'?(a+.5)*C:l*C,z:o=='h'?l*C:(a+.5)*C};
    d.obj=models.door.clone(true);d.obj.position.set(d.x,0,d.z);d.obj.rotation.y=o=='v'?Math.PI/2:0;d.obj.traverse(m=>{if(m.isMesh){m.castShadow=m.receiveShadow=true}});
    d.leaf=d.obj.getObjectByName('Glass');d.q0=d.leaf.quaternion.clone();{const q=new T.Quaternion();let n=d.leaf;const ch=[];while(n!==d.obj){ch.unshift(n);n=n.parent}for(const k of ch)q.multiply(k.quaternion);d.axis=new T.Vector3(0,1,0).applyQuaternion(q.invert())}d.dir=(o=='h'&&l==12)||(o=='v'&&[6,20,13].includes(l))||st==2?1:-1;L.group.add(d.obj);
    if(d.exit&&a==12){d.obj.scale.x*=-1}
    d.rect=o=='h'?{x0:d.x-C/2,x1:d.x+C/2,z0:d.z-.08,z1:d.z+.08,d}:{z0:d.z-C/2,z1:d.z+C/2,x0:d.x-.08,x1:d.x+.08,d};
    L.doors.push(d)}
  // beds
  const bed=(x,z,r,k='bed')=>prop(k,x,z,r,1.05,2.05,.6);
  bed(1,1.35,0);bed(3,1.35,0,'bed2');bed(5.2,1.35,0);bed(1.25,4.6,Math.PI/2,'bed2');
  bed(8.6,1.35,0,'bed2');bed(10.6,1.35,0);bed(13.6,1.35,0,'bed2');
  bed(34.7,10.1,Math.PI/2);bed(34.7,12.2,Math.PI/2,'bed2');bed(34.7,14.1,Math.PI/2);
  bed(1.1,22.6,Math.PI);bed(2.9,22.6,Math.PI,'bed2');bed(4.8,22.6,Math.PI);
  const st=(x,z,r)=>prop('stretcher',x,z,r,1.95,.85,.9);
  st(18,2.4,.05);st(11.1,10.2,0);st(13.6,10.2,.04);st(11.1,12.4,-.03);st(31,21,0);st(24,7,.12);st(7.9,16.9,-.1);
  const cart=(x,z,r)=>prop('medcart',x,z,r,.85,.5,1);
  cart(16.2,3.9,.3);cart(33.2,20.6,1.57);cart(14.1,4.9,0);cart(2.2,15.6,.1);cart(30.6,13.9,1.5);
  const wc=(x,z,r)=>{rect(x,z,.8,.8,.9);put('wheelchair',x,z,r)};
  wc(10.6,19.4,2.3);wc(14.6,20.4,-2);wc(9.6,22.9,.5);wc(28.2,8.5,1.1);wc(20,16.9,2.6);
  const lk=(x,z,r)=>prop('locker',x,z,r,1.45,.45,2.1);
  lk(21.9,.42,0);lk(23.6,.42,0);lk(25.3,.42,0);lk(20.5,23.55,Math.PI);lk(22.2,23.55,Math.PI);lk(26.62,10,-Math.PI/2);lk(.42,10.2,Math.PI/2);lk(.42,11.9,Math.PI/2);
  // hiding lockers
  const hide=(x,z,r)=>{const o=prop('cabinet',x,z,r,1.0,.6,2);L.lockers.push({x,z,r,obj:o,fx:x+Math.sin(r)*.85,fz:z+Math.cos(r)*.85})};
  hide(14.4,23.5,Math.PI);hide(.48,8.2,Math.PI/2);hide(35.5,16.2,-Math.PI/2);hide(28.05,3,-Math.PI/2);hide(17.9,14.4,0+Math.PI);hide(23.5,18.5,0);hide(9.5,5.6,Math.PI);hide(35.4,8.2,-Math.PI/2);hide(7.08,19,-Math.PI/2);hide(20.4,5.5,Math.PI);
  // desks (procedural)
  const dg=[];const bx=(w,h,d,x,y,z)=>{const g=new T.BoxGeometry(w,h,d);g.translate(x,y,z);dg.push(g)};
  bx(1.2,.04,.62,0,.75,0);for(const x of[-.56,.56])for(const z of[-.27,.27])bx(.04,.73,.04,x,.365,z);bx(.38,.5,.54,.36,.48,0);bx(.02,.12,.02,.36,.6,.28);bx(.02,.12,.02,.36,.4,.28);bx(1.1,.3,.02,0,.58,-.27);
  const deskG=mergeGeometries(dg);deskG.setAttribute('color',new T.BufferAttribute(new Float32Array(deskG.attributes.position.count*3).fill(.8),3));
  const desk=(x,z,r)=>{const m=new T.Mesh(deskG,mats.metal);m.position.set(x,0,z);m.rotation.y=r;m.castShadow=m.receiveShadow=true;L.group.add(m);const s=Math.abs(Math.sin(r))>.7;rect(x,z,s?.62:1.2,s?1.2:.62,.78);L.desks.push({x,z,r,reg:regionAt(x,z)})};
  desk(6.5,4.9,-Math.PI/2);
  desk(20.5,.6,0);desk(28.05,5.1,-Math.PI/2);desk(34.5,5.4,Math.PI);desk(2.6,9.5,0);desk(5.55,14.2,-Math.PI/2);desk(16.05,14.2,-Math.PI/2);desk(17.2,9.6,0);desk(25.6,14.5,Math.PI);desk(30.9,9.6,0);desk(.48,19.6,Math.PI/2);desk(16.05,22.4,-Math.PI/2);desk(22.2,18.45,0);desk(35.55,22.6,-Math.PI/2);desk(27.6,18.45,0);
  // rubble + paper instanced
  const inst=(g,m,n,f)=>{const I=new T.InstancedMesh(g,m,n),o=new T.Object3D();for(let i=0;i<n;i++){f(o,i);o.updateMatrix();I.setMatrixAt(i,o.matrix)}I.receiveShadow=true;L.group.add(I);return I};
  const spot=()=>{for(;;){const x=rng()*W*C,z=rng()*H*C;if(wallNear(x,z)<.14)continue;if(rng()>.35&&wallNear(x,z)>.6)continue;return[x,z]}};
  const rg=new T.DodecahedronGeometry(.05,0);rg.setAttribute('color',new T.BufferAttribute(new Float32Array(rg.attributes.position.count*3).fill(.8),3));
  inst(rg,mats.plaster,620,o=>{const[x,z]=spot(),s=.25+rng()*rng()*1.5;o.position.set(x,.015*s,z);o.rotation.set(rng()*6,rng()*6,rng()*6);o.scale.set(s*1.3,s*.55,s)});
  const pg=new T.PlaneGeometry(.21,.3,1,3);pg.rotateX(-Math.PI/2);{const p=pg.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,Math.abs(p.getZ(i))*.06);pg.computeVertexNormals()}
  inst(pg,mats.paper,150,o=>{const[x,z]=spot();o.position.set(x,.006+rng()*.004,z);o.rotation.set(0,rng()*6.3,0);o.scale.setScalar(1)});
  // decals
  const dec=(n,x,y,z,w,h,rx,ry,rz=0)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),mats['b_'+n]);m.position.set(x,y,z);m.rotation.set(rx,ry,rz,'YXZ');m.receiveShadow=true;m.renderOrder=2;L.group.add(m)};
  const F=-Math.PI/2;
  dec('pool',13,.008,20.9,2.1,2.1,F,0);dec('pool',18.2,.008,3,1.9,1.9,F,1);dec('pool',31,.008,21.9,2,2,F,2);dec('pool',27,.008,7.6,1.5,1.5,F,.6);
  for(let i=0;i<5;i++)dec('drag',12.75,.007+i*.0004,19.2-i*1.25,1.1,1.5,F,(i%2)*Math.PI);
  for(let i=0;i<6;i++)dec('drag',27.6+(i*1.3),.007+i*.0004,7.6,1.1,1.5,F,Math.PI/2+(i%2)*Math.PI);
  dec('text',3.75,1.65,8.89,1.9,1.9,0,Math.PI);
  dec('splat',13.9,1.5,18.11,1.6,1.6,0,0);dec('splat',20.89,1.4,1.8,1.5,1.5,0,-Math.PI/2);dec('splat',33,1.5,23.89,1.6,1.6,0,Math.PI);dec('splat',.11,1.5,16.6,1.5,1.5,0,Math.PI/2);dec('splat',10,1.4,8.89,1.3,1.3,0,Math.PI);
  // lamps
  const tube=new T.CylinderGeometry(.018,.018,1.15,8);tube.rotateZ(Math.PI/2);const box=new T.BoxGeometry(1.3,.06,.2);
  box.setAttribute('color',new T.BufferAttribute(new Float32Array(box.attributes.position.count*3).fill(.6),3));
  const lamp=(x,z,mode,rot=0)=>{const g=new T.Group(),m=new T.MeshBasicMaterial({color:0});const t1=new T.Mesh(tube,m),t2=new T.Mesh(tube,m);t1.position.set(0,-.05,.05);t2.position.set(0,-.05,-.05);g.add(new T.Mesh(box,mats.metal),t1,t2);g.position.set(x,RH-.04,z);g.rotation.y=rot;L.group.add(g);L.lamps.push({x,y:RH-.25,z,mode,m,v:0,seed:rng()*100})};
  // mode: 1 flicker  2 steady-weak  0 dead (until power)
  lamp(3.75,7.5,0);lamp(9,7.5,1);lamp(17,7.5,0);lamp(23,7.5,0);lamp(32,7.5,1);lamp(3.75,16.5,0);lamp(12.5,16.5,2);lamp(19,16.5,0);lamp(27,16.5,1);lamp(34,16.5,0);lamp(7.5,12,0,1.57);lamp(28.5,12,0,1.57);lamp(18,21,0,1.57);
  lamp(3.5,3,2);lamp(11,3,0);lamp(18,3,1);lamp(24.7,3,0);lamp(32,3,0);lamp(3,12,0);lamp(12.5,11.5,1);lamp(20,11.5,0);lamp(33,12,0);lamp(3.5,21,0);lamp(12,21,0);lamp(22,21,0);lamp(31,21,1);
  // breaker box
  {const g=new T.Group();const b=(w,h,d,x,y,z,m)=>{const q=new T.BoxGeometry(w,h,d);q.setAttribute('color',new T.BufferAttribute(new Float32Array(q.attributes.position.count*3).fill(.8),3));const k=new T.Mesh(q,m);k.position.set(x,y,z);k.castShadow=k.receiveShadow=true;g.add(k);return k};
   b(1.05,1.05,.06,0,0,.03,mats.rust);b(1.05,.05,.24,0,.52,.12,mats.metal);b(1.05,.05,.24,0,-.52,.12,mats.metal);b(.05,1.05,.24,-.52,0,.12,mats.metal);b(.05,1.05,.24,.52,0,.12,mats.metal);
   const dr=b(.95,1.05,.04,.95,0,.42,mats.metal);dr.rotation.y=-1.1;
   L.slots=[];for(let i=0;i<5;i++){const x=-.36+i*.18;b(.11,.06,.06,x,.17,.08,mats.dark);b(.11,.06,.06,x,-.17,.08,mats.dark);L.slots.push(new T.Vector3(x,0,.11))}
   L.led=new T.Mesh(new T.SphereGeometry(.025,10,8),new T.MeshBasicMaterial({color:0xff1808}));L.led.position.set(0,.38,.1);g.add(L.led);
   b(.07,1.0,.07,-.3,1.0,.05,mats.rust);b(.07,1.0,.07,.2,1.0,.05,mats.rust);
   g.position.set(31.5,1.45,.11);L.group.add(g);L.breaker=g;rect(31.5,.2,1.1,.3,2)}
  // exit sign
  {const c=document.createElement('canvas');c.width=256;c.height=96;const q=c.getContext('2d');q.fillStyle='#160202';q.fillRect(0,0,256,96);q.fillStyle='#ff3a28';q.font='bold 74px sans-serif';q.textAlign='center';q.fillText('EXIT',128,74);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;
   L.exitSign=new T.Mesh(new T.BoxGeometry(.7,.26,.06),new T.MeshBasicMaterial({map:t}));L.exitSign.position.set(18,2.62,23.85);L.exitSign.material.color.setScalar(1.3);L.group.add(L.exitSign)}
  // navigation grid, .25 m
  const N=.25,NW=Math.round(W*C/N),NH=Math.round(H*C/N);const nav=new Uint8Array(NW*NH);
  for(let j=0;j<NH;j++)for(let i=0;i<NW;i++){const x=(i+.5)*N,z=(j+.5)*N;let b=0;for(const r of L.rects){const dx=Math.max(r.x0-x,0,x-r.x1),dz=Math.max(r.z0-z,0,z-r.z1),d=Math.hypot(dx,dz);if(d<.33){b=1;break}if(d<.55)b=2}nav[j*NW+i]=b}
  L.nav=nav;
  const cell=(x,z)=>Math.min(NH-1,Math.max(0,z/N|0))*NW+Math.min(NW-1,Math.max(0,x/N|0));
  L.free=(x,z)=>nav[cell(x,z)]!=1;
  const nearest=c=>{if(nav[c]!=1)return c;const cx=c%NW,cy=c/NW|0;for(let r=1;r<14;r++){let bst=-1,bd=1e9;for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){if(Math.max(Math.abs(i),Math.abs(j))!=r)continue;const x=cx+i,y=cy+j;if(x<0||y<0||x>=NW||y>=NH)continue;if(nav[y*NW+x]!=1&&i*i+j*j<bd){bd=i*i+j*j;bst=y*NW+x}}if(bst>=0)return bst}return c};
  const gs=new Float32Array(NW*NH),from=new Int32Array(NW*NH);
  const clear=(x0,z0,x1,z1)=>{const d=Math.hypot(x1-x0,z1-z0),n=Math.ceil(d/.12);for(let i=1;i<n;i++)if(nav[cell(x0+(x1-x0)*i/n,z0+(z1-z0)*i/n)])return false;return true};
  L.path=(x0,z0,x1,z1)=>{const s=nearest(cell(x0,z0)),e=nearest(cell(x1,z1));gs.fill(1e9);gs[s]=0;from[s]=-1;const B=[[s]];let f=0;const ex=e%NW,ey=e/NW|0;const h=c=>Math.hypot(c%NW-ex,(c/NW|0)-ey);const heap=[[h(s),s]];
    const push=(k,c)=>{let i=heap.length;heap.push([k,c]);while(i){const p=(i-1)>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p}};
    const pop=()=>{const t=heap[0],l=heap.pop();if(heap.length){heap[0]=l;let i=0;for(;;){let m=i,a=2*i+1;if(a<heap.length&&heap[a][0]<heap[m][0])m=a;if(a+1<heap.length&&heap[a+1][0]<heap[m][0])m=a+1;if(m==i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m}}return t[1]};
    while(heap.length){const c=pop();if(c==e)break;const cx=c%NW,cy=c/NW|0;for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){if(!i&&!j)continue;const x=cx+i,y=cy+j;if(x<0||y<0||x>=NW||y>=NH)continue;const n=y*NW+x;if(nav[n]==1)continue;if(i&&j&&(nav[cy*NW+x]==1||nav[y*NW+cx]==1))continue;const g=gs[c]+(i&&j?1.414:1)*(nav[n]==2?2.2:1);if(g<gs[n]-1e-4){gs[n]=g;from[n]=c;push(g+h(n),n)}}}
    if(gs[e]>=1e9)return null;let P=[];for(let c=e;c!=-1;c=from[c])P.push([(c%NW+.5)*N,((c/NW|0)+.5)*N]);P.reverse();
    const out=[P[0]];let i=0;while(i<P.length-1){let j=Math.min(P.length-1,i+28);while(j>i+1&&!clear(...P[i],...P[j]))j--;out.push(P[j]);i=j}out.len=gs[e]*N;return out};
  // line of sight against walls, closed doors and tall props
  L.los=(x0,z0,x1,z1,ign)=>{const dx=x1-x0,dz=z1-z0;const hit=r=>{let a=0,b=1;for(const[p,d,l,h]of[[x0,dx,r.x0,r.x1],[z0,dz,r.z0,r.z1]]){if(Math.abs(d)<1e-6){if(p<l||p>h)return false}else{let t=(l-p)/d,u=(h-p)/d;if(t>u)[t,u]=[u,t];a=Math.max(a,t);b=Math.min(b,u);if(a>b)return false}}return true};
    for(const r of L.rects)if((r.w||r.h>1.5)&&r!==ign&&hit(r))return false;for(const d of L.doors)if(d.ang<.5&&hit(d.rect))return false;return true};
  // horizontal ray for the bounce light
  L.ray=(x,z,dx,dz,max)=>{let m=max;const t=r=>{let a=0,b=m;for(const[p,d,l,h]of[[x,dx,r.x0,r.x1],[z,dz,r.z0,r.z1]]){if(Math.abs(d)<1e-6){if(p<l||p>h)return}else{let u=(l-p)/d,v=(h-p)/d;if(u>v)[u,v]=[v,u];a=Math.max(a,u);b=Math.min(b,v);if(a>b)return}}if(a<m)m=a};for(const r of L.rects)if(r.w||r.h>1.5)t(r);for(const d of L.doors)if(d.ang<.5)t(d.rect);return m};
  L.collide=(p,rad)=>{for(let k=0;k<2;k++){const f=r=>{const cx=Math.max(r.x0,Math.min(p.x,r.x1)),cz=Math.max(r.z0,Math.min(p.z,r.z1));let dx=p.x-cx,dz=p.z-cz,d=Math.hypot(dx,dz);if(d>=rad)return;if(d<1e-5){const q=[p.x-r.x0,r.x1-p.x,p.z-r.z0,r.z1-p.z],i=q.indexOf(Math.min(...q));if(i==0)p.x=r.x0-rad;if(i==1)p.x=r.x1+rad;if(i==2)p.z=r.z0-rad;if(i==3)p.z=r.z1+rad;return}p.x+=dx/d*(rad-d);p.z+=dz/d*(rad-d)};for(const r of L.rects)f(r);for(const d of L.doors)if(d.ang<.45)f(d.rect)}};
  return L}
