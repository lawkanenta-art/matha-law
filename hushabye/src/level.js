import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
export const C=1.5,W=26,H=20,RH=3.6,DH=2.5;
const MAP=[...Array(6).fill('ZZZZZZZZZNNNNNNNNNNDDDDDDD'),...Array(2).fill('.'.repeat(26)),...Array(6).fill('..PPPPPHHHHHHHHHHHSSSSSS..'),...Array(2).fill('.'.repeat(26)),...Array(4).fill('GGGGGGGLLLLLLLLLLOOOOOOOOO')];
export const region=(x,y)=>x<0||y<0||x>=W||y>=H?'#':MAP[y][x];
export const regionAt=(x,z)=>region(Math.floor(x/C),Math.floor(z/C));
const STYLE={'.':['wall','check'],L:['wall','check'],G:['wall','wood'],O:['wall','wood'],H:['brick','conc'],P:['brick','conc'],S:['brick','conc'],N:['night','wood'],D:['night','wood'],Z:['night','conc']};
export const NAMES={L:'Lobby',G:'Gift shop',O:'Records office',H:'Assembly hall',P:'Mixing room',S:'Packing',N:'Nursery',D:'Dormitory',Z:'The Great Music Box','.':'Corridor'};
const DOORS=[['h',11,16,2,'gate'],['v',17,7,1],['v',17,17,0],['h',12,14,0],['v',10,7,0],['v',11,18,0],['v',11,2,0],['v',10,24,0],['h',10,8,0],['h',13,6,0],['v',3,19,1],['h',22,6,0],['h',4,6,2,'moon'],['h',11,20,2,'front'],['h',12,20,2,'front'],['h',4,0,2,'exit']];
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
  const UV={wall:3.6,night:3.6,brick:2.4,plaster:3,wood:2.6,conc:3,check:2.6};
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
      const us=[u0,a*C+.1,a*C+.4,a*C+1.1,a*C+1.4,u1],vs=door?[DH,2.9,RH]:[0,.12,.45,1.2,2.5,3.2,RH];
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
  pipe(.1,9.35,38.9,9.35,3.42,.08);pipe(.1,9.62,38.9,9.62,3.46,.05);pipe(.1,23.6,38.9,23.6,3.42,.08);pipe(10.7,15,26.9,15,3.4,.11);pipe(10.7,18.4,26.9,18.4,3.4,.07);pipe(3.3,20.5,10.3,20.5,3.3,.12);
  for(const k in geo){const m=new T.Mesh(mergeGeometries(geo[k]),mats[k]);m.receiveShadow=true;m.castShadow=!['wood','conc','check','ceil','trim'].includes(k);m.matrixAutoUpdate=false;L.group.add(m)}

  const rect=(x,z,w,d,h)=>{const r={x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,h};L.rects.push(r);return r};
  const put=(n,x,z,ry=0,sh=true)=>{const o=models[n].clone(true);o.position.set(x,o.position.y,z);o.rotation.y=ry;o.traverse(m=>{if(m.isMesh){m.castShadow=sh;m.receiveShadow=true}});L.group.add(o);return o};
  const prop=(n,x,z,ry,w,d,h=1)=>{const s=Math.abs(Math.sin(ry))>.7;rect(x,z,s?d:w,s?w:d,h);return put(n,x,z,ry)};
  // doors
  for(const [o,a,l,st,id] of DOORS){const d={o,a,l,id,lock:st==2,open:st==1?1:0,ang:st==1?1:0,vel:0,x:o=='h'?(a+.5)*C:l*C,z:o=='h'?l*C:(a+.5)*C};
    d.obj=models.door.clone(true);d.obj.position.set(d.x,0,d.z);d.obj.rotation.y=o=='v'?Math.PI/2:0;if(id)d.obj.traverse(m=>{if(m.isMesh){m.material=m.material.clone();m.material.color.set(id=='moon'?0xd8b060:id=='exit'?0xd07060:0x90a0c8)}});d.obj.traverse(m=>{if(m.isMesh){m.castShadow=m.receiveShadow=true}});
    d.leaf=d.obj.getObjectByName('Glass');d.q0=d.leaf.quaternion.clone();{const q=new T.Quaternion();let n=d.leaf;const ch=[];while(n!==d.obj){ch.unshift(n);n=n.parent}for(const k of ch)q.multiply(k.quaternion);d.axis=new T.Vector3(0,1,0).applyQuaternion(q.invert())}
    d.dir=(o=='h'&&[16,14,20].includes(l)&&id!='gate'&&l!=14)||(o=='h'&&l==8)||(o=='v'&&[17,18].includes(l))?1:-1;L.group.add(d.obj);if(id=='front'&&a==12)d.obj.scale.x*=-1;
    d.rect=o=='h'?{x0:d.x-C/2,x1:d.x+C/2,z0:d.z-.08,z1:d.z+.08,d}:{z0:d.z-C/2,z1:d.z+C/2,x0:d.x-.08,x1:d.x+.08,d};L.doors.push(d)}
  L.door=id=>L.doors.find(d=>d.id==id);
  const vc=(g,v=.8)=>{g.setAttribute('color',new T.BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(v),3));return g};L.vc=vc;
  const box=(w,h,d,x,y,z,m,p=L.group)=>{const o=new T.Mesh(vc(new T.BoxGeometry(w,h,d)),m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;p.add(o);return o},cyl=(r,r2,h,x,y,z,m,p=L.group,n=24)=>{const o=new T.Mesh(vc(new T.CylinderGeometry(r,r2,h,n)),m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;p.add(o);return o};L.box=box;L.cyl=cyl;
  const PI=Math.PI;
  // lobby: reception desk, plinth
  box(3.2,1.05,.7,13.2,.525,27.2,mats.woodp);box(3.4,.06,.9,13.2,1.08,27.2,mats.metal);rect(13.2,27.2,3.4,.9,1.1);
  cyl(.95,1.05,.34,21.3,.17,26.4,mats.woodp);cyl(.97,.97,.05,21.3,.355,26.4,mats.brass);rect(21.3,26.4,1.9,1.9,.4);L.plinth={x:21.3,z:26.4,y:.38};
  const shelf=(x,z,r)=>{const o=prop('shelf',x,z,r,2.7,.75,2);return o};
  // gift shop
  L.toyShelves=[];const ts=(x,z,r,n=3,len=2.4)=>{const g=new T.Group();g.position.set(x,0,z);g.rotation.y=r;L.group.add(g);for(const s of[-1,1])box(.05,1.9,.42,s*len/2,.95,0,mats.woodp,g);for(let i=0;i<=n;i++)box(len,.04,.42,0,.25+i*.52,0,mats.woodp,g);box(len,1.9,.03,0,.95,-.2,mats.woodp,g);const sd=Math.abs(Math.sin(r))>.7;rect(x,z,sd?.45:len,sd?len:.45,1.9);g.updateMatrixWorld(true);for(let i=0;i<n;i++)L.toyShelves.push({g,y:.27+i*.52,len})};
  ts(2,24.4,0);ts(5,24.4,0);ts(.38,27.3,PI/2);ts(3.4,29.65,PI);ts(7.2,29.65,PI);
  cyl(.55,.6,.9,5.2,.45,27.1,mats.woodp);cyl(.58,.58,.04,5.2,.92,27.1,mats.brass);rect(5.2,27.1,1.1,1.1,1);
  box(1.1,.75,.7,9.4,.375,25,mats.woodp);rect(9.4,25,1.1,.7,.8);
  // lobby dressing: round benches, paper bunting, piled stock; loose toys elsewhere
  for(const[x,z]of[[14.2,24.9],[23.9,29.2]]){box(1.7,.07,.5,x,.45,z,mats.woodp);for(const s of[-.7,.7])box(.08,.43,.42,x+s,.215,z,mats.metal);rect(x,z,1.7,.5,.5)}
  {const pal=[0xb6402c,0x2f6fb3,0xe0a92e,0x4f8a4a,0xd9cfb8],g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-.13,0,0,.13,0,0,0,-.3,0],3));g.setAttribute('normal',new T.Float32BufferAttribute([0,0,1,0,0,1,0,0,1],3));g.setIndex([0,2,1]);const o=new T.Object3D(),c=new T.Color(),P=[];for(const[x0,z0,x1,z1]of[[10.7,24.3,25.3,29.6],[25.3,24.3,10.7,29.6],[.3,24.3,10.3,29.6],[10.8,12.3,26.8,20.7],[13.7,.4,28.3,8.6]]){const n=Math.hypot(x1-x0,z1-z0)/.34|0;for(let i=0;i<n;i++){const t=(i+.5)/n;P.push([x0+(x1-x0)*t,3.45-Math.sin(t*PI)*.55-Math.abs(Math.sin(t*PI*3))*.07,z0+(z1-z0)*t,Math.atan2(-(z1-z0),x1-x0)])}}const I=new T.InstancedMesh(g,new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.9}),P.length);P.forEach((p,i)=>{o.position.set(p[0],p[1],p[2]);o.rotation.set((rng()-.5)*.5,p[3],(rng()-.5)*.2);o.scale.setScalar(rng()<.12?0:1);o.updateMatrix();I.setMatrixAt(i,o.matrix);I.setColorAt(i,c.set(pal[i%5]))});L.group.add(I)}
  prop('boxes',16.3,29,.8,1.2,1.2,.5);prop('boxes',24.6,24.9,2.2,1.2,1.2,.5);
  for(const[x,z,r]of[[1.5,25.3,.4],[9.3,28.9,-2],[15.4,24.95,.2],[38.3,25.3,-.8],[28.2,12.9,.5],[30.3,19.9,2.6],[14,20.4,2.4],[15.15,2.6,.4],[22.3,2.7,0],[29.9,2.7,.3],[37.1,6.4,-2.4],[3.5,8.5,2.6],[10.2,.8,-.5],[2.5,14.5,-1.2],[26.4,21.5,.2]]){const o=put('teddy',x,z,r);o.rotation.z=rng()<.4?PI/2-.15:0;if(o.rotation.z)o.position.y=.12}
  // office
  const desk=(x,z,r)=>{const g=new T.Group();g.position.set(x,0,z);g.rotation.y=r;L.group.add(g);box(1.4,.05,.7,0,.76,0,mats.woodp,g);for(const s of[-.6,.6])box(.1,.74,.6,s,.37,0,mats.woodp,g);box(1.2,.35,.03,0,.55,-.3,mats.woodp,g);const sd=Math.abs(Math.sin(r))>.7;rect(x,z,sd?.7:1.4,sd?1.4:.7,.8)};
  desk(34,25,0);desk(29.5,29.4,PI);for(const x of[27.5,29,36.4,37.9])prop('locker',x,24.37,0,1.45,.45,2.1);prop('boxes',37.3,28.6,.4,1.3,1.3,.5);
  // assembly hall
  for(let i=0;i<4;i++)put('conveyor',15.6+i*1.98,16.4,PI/2);rect(18.57,16.4,8.1,.98,.8);prop('press',23.9,16.4,-PI/2,1.9,2.2,3);prop('crate',12,20.3,.1,1.3,.9,.7);prop('boxes',25.6,20,0,1.3,1.3,.5);shelf(25.3,12.5,0);shelf(21.6,20.45,PI);prop('boxes',11.5,13.2,1,1.3,1.3,.5);L.belt={x0:14.7,x1:22.4,z:16.4,y:.82};
  // mixing room vats
  L.vats=[];[[4,0x6a3f8f],[5.6,0xe9e4d4],[7.2,0x2f6fb3],[8.8,0xe0a92e]].forEach(([x,c],i)=>{cyl(.58,.58,1.9,x,1.25,12.85,mats.metal);cyl(.62,.62,.07,x,2.2,12.85,mats.rust);cyl(.62,.62,.07,x,.32,12.85,mats.rust);const pm=new T.MeshStandardMaterial({color:c,roughness:.16,envMapIntensity:1.5});const b=new T.Mesh(new T.BoxGeometry(.62,.5,.02),pm);b.position.set(x,1.35,13.43);L.group.add(b);for(let k=0;k<3;k++){const q=new T.Mesh(new T.CapsuleGeometry(.035+.02*k%.03,.25+.17*k,4,8),pm);q.position.set(x-.2+k*.17,1.05-.07*k,13.44);L.group.add(q)}
    const pu=new T.Mesh(new T.CircleGeometry(.5+.1*i%.2,20),pm);pu.rotation.x=-PI/2;pu.position.set(x+.1,.006,13.95);L.group.add(pu);box(.24,.95,.24,x,.475,14.3,mats.metal);const btn=new T.Mesh(new T.CylinderGeometry(.085,.085,.07,24),new T.MeshStandardMaterial({color:c,roughness:.3,emissive:c,emissiveIntensity:.12}));btn.position.set(x,.98,14.3);btn.castShadow=true;L.group.add(btn);rect(x,12.85,1.2,1.2,2);rect(x,14.3,.3,.3,.9);L.vats.push({x,z:14.3,btn,c})});
  cyl(.3,.36,.95,6.4,.475,19.3,mats.metal);rect(6.4,19.3,.7,.7,.9);L.starPed={x:6.4,z:19.3,y:.97};L.starLid=new T.Mesh(new T.SphereGeometry(.24,24,14,0,7,0,PI/2),new T.MeshStandardMaterial({color:0xbfd8e0,transparent:true,opacity:.28,roughness:.05}));L.starLid.position.set(6.4,.95,19.3);L.group.add(L.starLid);
  prop('boxes',9.5,20,2,1.2,1.2,.5);
  // packing
  shelf(28.9,12.5,0);shelf(32.2,12.5,0);shelf(29,20.45,PI);prop('boxes',34,19.9,.5,1.3,1.3,.5);prop('crate',31.4,16.6,.5,1.4,1,.7);prop('boxes',29,16.2,2.2,1.3,1.3,.5);
  // nursery + dormitory beds
  const bed=(x,z,r)=>{const sd=Math.abs(Math.sin(r))>.7;rect(x,z,sd?2.05:1.05,sd?1.05:2.05,.6);put('bed',x,z,r)};
  for(const x of[15.2,17.6,22.4,24.8])bed(x,1.25,0);bed(27.2,1.25,0);bed(14.6,7.4,PI/2);bed(25.6,7.6,PI/2);const rockObj=prop('rocking',17.6,5.4,.7,1.2,.9,.9);prop('crate',23.4,4.6,-.5,1.45,1.1,.7);L.chest={x:23.4,z:4.6};
  for(const x of[30,32.4,34.8,37.2])bed(x,1.25,0);bed(29.9,7.7,PI);bed(36.6,7.7,PI);
  // hiding wardrobes
  const hide=(x,z,r)=>{const o=prop('cabinet',x,z,r,1.0,.6,2);L.lockers.push({x,z,r,obj:o,fx:x+Math.sin(r)*.85,fz:z+Math.cos(r)*.85})};
  hide(2.9,21.45,0);hide(28,21.45,0);hide(37.5,21.45,0);hide(10.9,19.6,PI/2);hide(26.6,18.8,-PI/2);hide(35.55,13.2,-PI/2);hide(13.95,3.6,PI/2);hide(38.5,4.4,-PI/2);hide(10.4,9.45,0);hide(24.5,9.45,0);hide(.45,14.2,PI/2);hide(38.55,13.6,-PI/2);hide(3.5,18.3,PI/2);
  // great music box
  {const g=new T.Group();g.position.set(6.7,0,3.9);L.group.add(g);cyl(2.1,2.3,.5,0,.25,0,mats.woodp,g,40);cyl(2.15,2.15,.07,0,.52,0,mats.brass,g,40);cyl(1.5,1.5,.5,0,.8,0,mats.woodp,g,40);const disk=new T.Group();disk.position.y=1.06;g.add(disk);cyl(1.75,1.75,.07,0,0,0,mats.brass,disk,40);cyl(.34,.34,1.5,0,.75,0,mats.brass,disk,28);const pins=[];for(let i=0;i<150;i++){const p=new T.BoxGeometry(.03,.02,.02);p.translate(.35,0,0);p.rotateY(i*2.399);p.translate(0,.1+(i%30)*.045,0);pins.push(vc(p,.9))}disk.add(new T.Mesh(mergeGeometries(pins),mats.brass));L.disk=disk;
   const key=new T.Group();key.position.set(0,.8,2.0);g.add(key);{const a=cyl(.07,.07,.9,0,0,0,mats.brass,key);a.rotation.x=PI/2;for(const s of[-1,1]){const t=new T.Mesh(vc(new T.TorusGeometry(.24,.06,10,28)),mats.brass);t.position.set(s*.27,0,.42);t.castShadow=true;key.add(t)}}L.boxKey=key;rect(6.7,3.9,4.1,4.1,1.2);rect(6.7,6.1,.9,.8,1);L.gmb={x:6.7,z:6.3};
   L.zlamp=[];for(let i=0;i<3;i++){const b=new T.Mesh(new T.SphereGeometry(.07,14,10),new T.MeshStandardMaterial({color:0x332211,emissive:0xffa030,emissiveIntensity:0}));b.position.set(-.45+i*.45,.62,2.16);g.add(b);L.zlamp.push(b)}}
  // wound machines: wall sockets beside doors / machines
  const sock=(x,y,z,r)=>{const g=new T.Group();g.position.set(x,y,z);g.rotation.y=r;L.group.add(g);box(.3,.42,.08,0,0,.04,mats.metal,g);const k=cyl(.075,.085,.05,0,.05,.1,mats.brass,g);k.rotation.x=PI/2;const l=new T.Mesh(new T.SphereGeometry(.022,10,8),new T.MeshBasicMaterial({color:0xff3018}));l.position.set(0,-.13,.09);g.add(l);return{x,z,g,led:l}};
  L.sockGate=sock(19,1.3,24.11,0);L.sockBelt=sock(14.3,.95,16.9,0);box(.12,.95,.12,14.3,.45,16.86,mats.metal);L.sockChest=sock(23.15,.45,5.16,-.5);
  // moon door lamps
  L.moonLamps=[0,1,2].map(i=>{const m=new T.Mesh(new T.SphereGeometry(.06,14,10),new T.MeshStandardMaterial({color:0x222018,emissive:0xffc050,emissiveIntensity:0}));m.position.set(6.35+i*.4,2.75,9.14);L.group.add(m);return m});
  // posters
  const po=(k,x,y,z,r,s=1)=>{const m=new T.Mesh(new T.PlaneGeometry(.85*s,1.2*s),mats['po_'+k]);m.position.set(x,y,z);m.rotation.set(0,r,(rng()-.5)*.05);m.receiveShadow=true;L.group.add(m);return m};
  po('a',15.1,1.75,24.11,0,1.3);po('e',23.9,1.75,24.11,0);po('d',10.61,1.6,28.6,PI/2);po('c',25.39,1.75,28.9,-PI/2,1.2);po('b',19.9,1.75,23.89,PI,1.1);po('a',24,1.75,23.89,PI);po('b',4.6,1.75,21.11,0);po('e',33,1.75,23.89,PI);po('b',14.3,1.75,9.11,0,1.1);po('c',27.5,1.75,9.11,0,1.1);po('e',12.3,1.75,11.89,PI);po('a',30.6,1.75,11.89,PI);po('c',26.89,1.8,14.3,-PI/2,1.3);po('d',35.6,1.5,29.89,PI);po('a',20.4,1.8,.11,0,1);po('b',33.4,1.9,8.89,PI);
  const ped=(x,z,r,y=0)=>{if(!y){cyl(.2,.25,.82,x,.41,z,mats.woodp);cyl(.27,.27,.04,x,.83,z,mats.brass);rect(x,z,.5,.5,.9);y=.85}const o=put('musicbox',x,z,r);o.position.y=y;L.mboxes.push({x,z,y,r,obj:o,on:0,fx:x+Math.sin(r)*.9,fz:z+Math.cos(r)*.9})};L.mboxes=[];
  ped(9.4,25,0,.75);ped(10.95,16.2,PI/2);ped(35.6,18.2,-PI/2);ped(26.2,9.5,0);ped(17.4,8.55,PI);ped(33.6,.5,0);ped(25.95,27,PI/2);ped(1.2,21.5,0);
  // wind-up toys that still hold spring tension
  L.toys=[];const toy=(n,x,z,r,w,ky,h=.5)=>{const o=n=='rocking'?null:put(n,x,z,r);if(o)rect(x,z,w,w,h);L.toys.push({n,x,z,r,obj:o||L.rock,ky,cool:0})};L.rock=rockObj;
  toy('train',7.9,27.9,.5,.6,.42);toy('robot',32,28,.2,.4,.62);toy('robot',22.5,12.7,0,.4,.62);toy('carousel',34.9,21.75,0,.7,1.75,1.2);toy('rocking',17.6,5.4,.7,1,1.05);toy('jack',31.9,20.45,PI,.4,.62);toy('train',31.3,7.9,2.6,.6,.42);toy('robot',9.9,18,-PI/2,.4,.62);toy('carousel',1,11.2,PI/2,.7,1.75,1.2);toy('jack',1.1,7.9,2.4,.45,.62);toy('jack',12.4,7.9,-2.4,.45,.62);toy('jack',12.4,1.1,-.8,.45,.62);toy('teddy',28.8,24.6,.3,.35,.5);
  // scattered paper and toy blocks
  const inst=(g,m,n,f)=>{const I=new T.InstancedMesh(g,m,n),o=new T.Object3D(),c=new T.Color();for(let i=0;i<n;i++){f(o,i,c);o.updateMatrix();I.setMatrixAt(i,o.matrix);if(c.used)I.setColorAt(i,c)}I.receiveShadow=true;I.castShadow=n<200;L.group.add(I);return I};L.inst=inst;
  const spot=()=>{for(;;){const x=rng()*W*C,z=rng()*H*C;if(wallNear(x,z)<.16)continue;if(rng()>.3&&wallNear(x,z)>.8)continue;return[x,z]}};
  const pg=new T.PlaneGeometry(.21,.3,1,3);pg.rotateX(-PI/2);{const p=pg.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,Math.abs(p.getZ(i))*.06);pg.computeVertexNormals()}
  inst(pg,mats.paper,170,o=>{const[x,z]=spot();o.position.set(x,.006+rng()*.004,z);o.rotation.set(0,rng()*6.3,0)});
  const pal=[0xb6402c,0x2f6fb3,0xe0a92e,0x4f8a4a,0xd9cfb8];inst(new T.BoxGeometry(.085,.085,.085),new T.MeshStandardMaterial({roughness:.6}),150,(o,i,c)=>{const[x,z]=spot();o.position.set(x,.043,z);o.rotation.set(0,rng()*6,0);c.set(pal[i%5]);c.used=1});
  const rg=vc(new T.DodecahedronGeometry(.05,0));inst(rg,mats.plaster,420,o=>{const[x,z]=spot(),s=.25+rng()*rng()*1.3;o.position.set(x,.015*s,z);o.rotation.set(rng()*6,rng()*6,rng()*6);o.scale.set(s*1.3,s*.55,s)});
  const dec=(n,x,y,z,w,h,rx,ry)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),mats['b_'+n]);m.position.set(x,y,z);m.rotation.set(rx,ry,0,'YXZ');m.receiveShadow=true;m.renderOrder=2;L.group.add(m)};
  for(let i=0;i<5;i++)dec('drag',20+(i*1.3),.007+i*.0004,22.4,1,1.5,-PI/2,PI/2+(i%2)*PI);dec('pool',19.3,.008,22.4,1.6,1.6,-PI/2,0);dec('splat',33.4,1.6,23.88,.01,.01,0,0);dec('pool',33.2,.008,6,1.8,1.8,-PI/2,1);
  // lamps
  const tube=new T.CylinderGeometry(.02,.02,1.15,8);tube.rotateZ(PI/2);const lb=vc(new T.BoxGeometry(1.3,.06,.24),.6);
  const lamp=(x,z,mode,rot=0,c=[1,.84,.6])=>{const g=new T.Group(),m=new T.MeshBasicMaterial({color:0});for(const s of[-.06,.06]){const t=new T.Mesh(tube,m);t.position.set(0,-.05,s);g.add(t)}g.add(new T.Mesh(lb,mats.metal));g.position.set(x,RH-.5,z);g.rotation.y=rot;for(const s of[-.5,.5]){const r=new T.Mesh(vc(new T.CylinderGeometry(.01,.01,.48,5),.5),mats.metal);r.position.set(s,.26,0);g.add(r)}L.group.add(g);L.lamps.push({x,y:RH-.7,z,mode,m,c,v:0,seed:rng()*100})};
  const cool=[.62,.78,1],mint=[.75,1,.85];
  lamp(21.3,27.3,2);lamp(13.5,26,1);lamp(5,26.6,2);lamp(2,28,0);lamp(33,27,1,0,mint);
  for(const[x,m]of[[3,1],[9,0],[17.3,2],[24,0],[30,1],[37.5,2]])lamp(x,22.5,m);for(const[x,m]of[[3.5,0],[6.7,2],[15.5,2],[22,1],[29,0],[34,2]])lamp(x,10.5,m,0,cool);lamp(1.5,16.5,2,1.57);lamp(37.5,16.5,1,1.57);
  lamp(18.5,16.4,2);lamp(13,13.5,0);lamp(24,19,1);lamp(6.3,16.3,2,0,mint);lamp(31,16.5,2);lamp(17,4.5,2,0,cool);lamp(24,4,1,0,cool);lamp(33.5,4.5,1,0,cool);lamp(6.7,7.6,2,0,cool);lamp(2.5,3.5,1,0,cool);lamp(11.3,3.5,1,0,cool);
  // navigation grid, .25 m
  const N=.25,NW=Math.round(W*C/N),NH=Math.round(H*C/N);const nav=new Uint8Array(NW*NH);
  L.rebuild=()=>{const R=L.rects.concat(L.doors.filter(d=>d.lock).map(d=>d.rect));for(let j=0;j<NH;j++)for(let i=0;i<NW;i++){const x=(i+.5)*N,z=(j+.5)*N;let b=0;for(const r of R){const dx=Math.max(r.x0-x,0,x-r.x1),dz=Math.max(r.z0-z,0,z-r.z1),d=Math.hypot(dx,dz);if(d<.33){b=1;break}if(d<.55)b=2}nav[j*NW+i]=b}};L.rebuild();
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
