import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {LITE,flatten,toLite} from './lite.js';
export const C=1.5,RH=3.2,DH=2.5;export let W=18,H=12,NAMES={};let MAP=[],STYLE={},DOORS=[];
const run=s=>s.split(' ').map(t=>t[0].repeat(+t.slice(1))).join('');const rows=(...a)=>a.flatMap(([n,s])=>Array(n).fill(run(s)));
const PI=Math.PI;
// Each job: floor plan, rooms, doors [h|v, cell, line, 0|3 swing, id], furniture, and where everything starts
export const JOBS=[
{map:rows([4,'K6 T4 B8'],[2,'.18'],[6,'L7 F6 E5']),names:{K:'Kitchen',T:'Bathroom',B:"Gerald's bedroom",L:'Living room',F:'Library',E:'Front hall','.':'Landing'},
 style:{K:['paper1','check'],T:['paper1','tile'],B:['night','wood'],L:['paper2','wood'],F:['paper2','wood'],E:['paper2','wood'],'.':['paper2','wood']},
 doors:[['h',3,4,0],['h',8,4,0],['h',13,4,0],['h',3,6,3],['h',10,6,3],['h',15,6,3],['v',9,7,0],['v',8,13,0],['v',2,6,0],['v',2,10,3],['h',15,12,0,'exit']],
 start:[23.3,16.4,0],mon:[21.5,2.6,0],goal:[24.6,1.9,'Read the bedtime story'],end:[22.3,2,.6],menu:[4.6,13.2],need:['milk','teddy','book'],
 items:{milk:[2.2,.98,.55],teddy:[13.6,.42,.75],book:[17.6,1.02,13.6]},
 bananas:[[21.5,13.5],[14,7.2],[2.4,3],[8.5,16.3],[24.7,8.2],[12.2,13]],radios:[[1.1,9.6,PI/2],[25.9,11.2,-PI/2],[9.5,5.6,PI]],hides:[[26.4,7.4,-PI/2],[16.3,.45,0],[10.95,9.9,PI/2],[.5,7.2,PI/2],[19.97,16.9,PI/2]],wps:[[2,7.5],[9,7.5],[16,7.5],[25,7.5],[5,3.5],[12,4.5],[18,4],[3,11.5],[8,15.5],[14,11.5],[16,16],[22.5,12]],
 build(f){f.counter(2.2,.5,0,2.6);f.fridge(4.6,.5,0);f.stove(7.3,.5,0);f.table(5.2,3.6,0,1.5,.9);f.chair(5.2,4.6,PI);f.chair(3.9,3.6,PI/2);
  f.bath(13.6,.75,0);f.toilet(10.6,.55,0);f.sink(11.7,.35,0);
  f.bed(24.6,1.3,0);f.shelfToys(18.2,.35,0);f.put('rocking',17,3.2,.8,1.1,1,.9);f.rug(21.3,3,2.6,1.9,0x5b7fb0);f.put('train',19.9,4.7,1,.6,.5,.4);f.put('robot',25.9,4.2,-1,.4,.4,.5);f.put('jack',20.4,.6,.2,.5,.5,.5);f.lampstand(26.4,.5);
  f.sofa(4.6,11.1,0);f.armchair(1.4,13.6,PI/2);f.tv(4.6,17.3,PI);f.rug(4.6,14,3.2,2.2,0xa8483a);f.table(4.6,13,0,1.2,.6,.42);f.plant(9.8,17.3);f.lampstand(.6,17.3);f.picture(7.5,1.8,9.11,0,'GERALD,\nAGE 6','Actual size not shown');
  f.books(13.2,9.4,0,2.4);f.books(12.4,17.65,PI,2.4);f.books(15.4,17.65,PI,2.4);f.books(19.15,16.3,-PI/2,2);f.table(17.6,13.6,0,1.2,.8);f.chair(17.6,14.5,PI);f.rug(15,13.6,3,2,0x39604a);f.globe(11.3,16.6);
  f.table(8.3,13.3,0,1,1);f.chair(8.3,12.3,0);f.chair(8.3,14.3,PI);f.put('boxes',24.9,5.1,.5,1.1,1.1,.5);f.toys(21.2,3.9);f.toys(6.5,15.4);f.armchair(17.3,11.2,-.7);f.stack(13.6,15);f.stack(16.2,11.6);f.basket(14.4,5.3);f.console(26.55,14.6,-PI/2);f.plant(20,17.3);f.rug(23.3,15,1.6,2.6,0x7c2f3c);f.picture(21.2,1.75,9.11,0,'NO EATING\nTHE SITTER','Before 9pm');f.picture(6.7,1.75,6.11,0,'HOUSE RULES','1. Be nice   2. Chew quietly');f.picture(18.5,1.8,8.89,PI,'HOME\nSWEET\nGNOME','');f.picture(17.3,1.8,.11,0,'I LOVE MY\nSITTERS','Yum (age 4)');
  f.lamps([[4.5,2.8,2],[12.2,2.8,1],[21.5,2.8,2,0,[1,.7,.85]],[4,7.5,2],[12,7.5,1],[20,7.5,2],[4.6,13.5,2],[15,13.5,2],[23.3,13.5,2]])}},
{map:rows([5,'W8 C4 M6'],[2,'.18'],[5,'A6 K6 E6']),names:{W:'Open-plan despair',C:'Copy room',M:'Meeting room (this could have been an email)',A:'Archive',K:'Canteen',E:'Lobby','.':'Corridor of ambition'},
 style:{W:['paper3','conc'],C:['paper3','check'],M:['paper3','wood'],A:['brick','conc'],K:['paper1','check'],E:['wall','check'],'.':['paper3','check']},
 doors:[['h',2,5,0],['h',6,5,0],['v',2,8,0],['h',10,5,0],['v',3,12,3],['h',15,5,0],['h',3,7,3],['v',9,6,0],['h',8,7,3],['v',9,12,0],['h',14,7,3],['h',15,12,0,'exit']],
 start:[23.3,16.3,0],mon:[20,4.6,.3],goal:[19.1,11.6,'Shred the forms'],end:[21.3,13.2,-1.2],menu:[22,14],need:['form1','form2','form3'],
 items:{form1:[1.2,.8,16.4],form2:[14.6,1.12,.7],form3:[22.6,.8,3.6]},
 bananas:[[11,12.6],[13.4,14.6],[15.6,12.4],[10.6,16.2],[16.3,9.5],[5,9],[3,4.4],[21.5,9.4]],radios:[[9.6,17.3,PI],[.6,8.2,PI/2],[26.3,9,-PI/2]],hides:[[12.5,.45,0],[.45,1,PI/2],[26.5,1,-PI/2],[8.5,12.5,-PI/2],[9.5,11,PI/2],[18.5,16.9,PI/2],[13,8.05,0]],wps:[[2,9],[9,9],[16,9],[25,9],[3.5,6],[10,4],[14,5.5],[19.5,5.8],[4,12.4],[7,16],[13,13.4],[17,15.6],[22.5,12.5]],
 build(f){for(const[x,z]of[[2.5,2.2],[5,2.2],[7.5,2.2],[10.2,2.2]])f.desk(x,z,0);for(const[x,z]of[[3,5.3],[6.6,5.3]])f.desk(x,z,PI);f.cooler(11.6,6.9,-PI/2);f.plant(.6,6.9);f.picture(4,1.8,.11,0,'TEAMWORK','Because blaming one person\nwould be rude');f.picture(8.5,1.8,.11,0,'DAYS SINCE\nAN INCIDENT','0');
  f.copier(14.6,.6,0);f.copier(16.6,.6,0);f.put('boxes',17.2,6.6,.4,1.2,1.2,.5);f.books(12.35,6.2,PI/2,2,1);
  f.table(22.6,3.6,0,3,1.3);for(const x of[21.6,22.6,23.6]){f.chair(x,2.5,0);f.chair(x,4.75,PI)}f.whiteboard(22.6,1.7,.13,0,'AGENDA\n1. Eat intern\n2. Biscuits\n3. Any other biscuits');f.plant(26.4,6.9);f.picture(26.89,1.8,4,-PI/2,'SYNERGY','Nobody knows');
  for(const z of[12.3,14.1])for(const x of[2.3,5.4])f.files(x,z);f.files(2.6,17.6);f.files(6,17.6);f.put('crate',7.9,16,1.2,1.3,.9,.7);f.desk(1.2,16.1,PI/2);f.picture(4.9,1.8,10.61,0,'IF FOUND,\nDO NOT FEED','Kevin (HR)');
  f.counter(15,10.95,0,3);f.fridge(17,11.1,0);f.vending(17.45,13,-PI/2);for(const[x,z]of[[11.6,14.3],[14.8,15.7]]){f.table(x,z,0,1.2,.8);f.chair(x-1,z,PI/2);f.chair(x+1,z,-PI/2)}f.picture(12.6,1.8,17.89,PI,'WET FLOOR','It is not water');
  f.stack(3.9,16.2,1);f.stack(8.5,11.2,1);f.put('boxes',1,14.4,.2,1.2,1.2,.5);f.cooler(18.5,6.4,PI/2);f.plant(18.5,.6);f.desk(8.4,5.3,PI);f.stack(13.4,7.1,1);f.reception(21.2,15.2,PI/2);f.shredder(19.1,11.1,0);f.sofa(25.9,13.4,-PI/2);f.plant(26.3,11.1);f.plant(20,17.4);f.rug(23.4,16,1.6,2.6,0x2f4f6f);f.picture(21,1.85,10.61,0,'EMPLOYEE OF\nTHE MONTH','Kevin. Every month.');f.picture(26.89,1.8,15.8,-PI/2,'HANG IN THERE','Security is asleep');
  f.lamps([[4,3.5,2],[9,3.5,1],[15,3.5,2],[22.5,3.8,2],[3,9,2],[11,9,1],[19,9,2],[4.5,14,1],[13.5,14,2],[22.5,13.5,2]],[.8,.95,1])}},
{map:0,names:{1:'Room 1',2:'Room 2',3:'Room 3',4:'Room 4',R:'Reception',K:'Kitchen of regret',U:'Laundry','.':'Hallway'},
 style:{1:['paper2','wood'],2:['night','wood'],3:['paper2','wood'],4:['night','wood'],R:['wall','check'],K:['paper1','check'],U:['brick','tile'],'.':['paper2','wood']},
 doors:[['h',2,4,0],['h',7,4,0],['h',12,4,0],['h',16,4,0],['v',1,5,0],['v',2,15,3],['h',3,6,3],['h',7,6,3],['h',16,6,3],['v',8,7,0],['v',7,13,0],['h',3,10,0,'exit']],
 start:[5.3,13.6,0],mon:[24.4,3.4,0],goal:[26.3,2.4,'Serve the pizza'],end:[26.3,1.25,0],menu:[5.2,11.4],need:['dip','napkins','drink'],
 items:{dip:[15.4,.98,9.65],napkins:[28.3,.92,14.4],drink:[1,.56,2.3]},
 bananas:[[9,7.4],[16.5,7.6],[13.4,12.6],[22,12.6],[11.5,4],[27,8.2],[4,5]],radios:[[10,9.6,0],[20.1,14.3,PI],[14.4,.6,0]],hides:[[6.8,.45,0],[9,5.4,PI/2],[15.5,5.4,PI/2],[21.9,.5,0],[29.5,7.4,-PI/2],[.5,7.5,PI/2],[22.3,14.55,PI]],wps:[[2,7.5],[10,7.5],[18,7.5],[27,7.5],[4,4.5],[11,4.6],[18,4.6],[24,4.8],[5,11],[14.5,12.5],[24,12.2],[27.4,11]],
 build(f){const bed=(x,z)=>f.bed(x,z,0);bed(3,1.3);bed(11,1.3);bed(18.4,1.3);f.stand(1,2.3-1.5);f.stand(1,2.3);f.coffin(5.2,4.8,0);f.picture(1.8,1.8,.11,0,'SLEEP WELL','No, really. Stay asleep.');f.picture(12.8,1.8,.11,0,'CHECKOUT 11AM','Or never');f.stand(9.4,.5);f.tv(13,5.5,PI);f.chair(20.9,4.6,-PI/2);f.stand(16.9,.5);f.table(16.4,3.1,0,1,.7);
  f.table(26.3,2.4-.2,0,1.5,.8);f.bed(29.1,1.3,0);f.rug(26.3,3.2,3,2.2,0x7c2f3c);f.lampstand(23.1,.5);f.lampstand(29.5,5.5);f.picture(24.6,1.85,.11,0,'BRENDA','Guest since 1971');
  f.rug(4,3.9,3,2,0x39604a);f.armchair(1,4.6,PI/2);f.armchair(13.9,3.9,-PI/2);f.rug(11.2,4,2.6,1.9,0xa8483a);f.armchair(20.4,2.6,-PI/2);f.stack(2.2,5.3);f.plant(14.5,5.5);f.armchair(29,4.4,-PI/2);f.reception(7.4,11.9,-PI/2);f.table(2.6,13.9,0,1.2,.6,.42);f.table(24.3,11.6,0,1.7,.9);f.basket(29.3,9.7);f.stack(12.3,10.9,1);f.sofa(1,11.6,PI/2);f.plant(.7,14.3);f.plant(9.9,14.3);f.rug(5.2,13,1.6,2.8,0x7c2f3c);f.picture(3.6,1.85,9.11,0,'BREAKFAST 7-10','Be breakfast 10-7');f.picture(7.9,1.85,9.11,0,'0 STARS','Would haunt again');
  f.counter(15.4,9.6,0,3);f.stove(17.7,9.6,0);f.fridge(18.9,9.65,0);f.table(15,12.6,0,1.9,.9);f.picture(16,1.8,14.89,PI,'STAFF MUST\nWASH CLAWS','');
  for(const x of[21.4,22.5,26.6,27.7])f.washer(x,9.55,0);f.table(28.3,14.4,0,1.5,.8);f.put('boxes',24.6,14.2,.3,1.2,1.2,.5);f.basket(26.2,14.2);f.picture(29.89,1.8,12,-PI/2,'LOST SOCKS','and souls');f.picture(13,1.8,8.89,PI,'NO RUNNING','unless chased');f.picture(20.4,1.8,6.11,0,'FIRE EXIT','There is no fire. Yet.');
  f.lamps([[3.7,3,1],[11,3,1],[18.5,3,0],[26.3,3,2,0,[1,.6,.45]],[3,7.5,2],[11,7.5,1],[19,7.5,2],[27,7.5,2],[5.3,12,2],[14.8,12,2],[24.5,12,1]],[1,.78,.5])}}];
JOBS[2].map=rows([4,'15 25 35 45'],[2,'.20'],[4,'R7 K6 U7']);
function use(j){const J=JOBS[j];MAP=J.map;W=MAP[0].length;H=MAP.length;STYLE=J.style;NAMES=J.names;DOORS=J.doors}
export const region=(x,y)=>x<0||y<0||x>=W||y>=H?'#':MAP[y][x];
export const regionAt=(x,z)=>region(Math.floor(x/C),Math.floor(z/C));
const isDoor=(o,a,l)=>DOORS.some(d=>d[0]==o&&d[1]==a&&d[2]==l);
function grid(us,vs,fn){ // fn(u,v)->[x,y,z,nx,ny,nz,U,V,ao]
  const p=[],n=[],t=[],c=[],ix=[];
  for(const v of vs)for(const u of us){const r=fn(u,v);p.push(r[0],r[1],r[2]);n.push(r[3],r[4],r[5]);t.push(r[6],r[7]);const a=r[8];c.push(a,a,a)}
  const w=us.length;for(let j=0;j<vs.length-1;j++)for(let i=0;i<w-1;i++){const a=j*w+i;ix.push(a,a+1,a+w,a+1,a+w+1,a+w)}
  // orient triangles to match the normal
  const A=new T.Vector3(p[3*ix[0]],p[3*ix[0]+1],p[3*ix[0]+2]),B=new T.Vector3(p[3*ix[1]],p[3*ix[1]+1],p[3*ix[1]+2]),D=new T.Vector3(p[3*ix[2]],p[3*ix[2]+1],p[3*ix[2]+2]);
  if(B.sub(A).cross(D.sub(A)).dot(new T.Vector3(n[0],n[1],n[2]))<0)for(let i=0;i<ix.length;i+=3){const q=ix[i+1];ix[i+1]=ix[i+2];ix[i+2]=q}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('uv',new T.Float32BufferAttribute(t,2));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(ix);return g}


export function buildLevel(scene,mats,models,rng,job){use(job);const J=JOBS[job];
  const L={J,wps:J.wps,wx:W*C,wz:H*C,rects:[],doors:[],lockers:[],lamps:[],desks:[],group:new T.Group()};scene.add(L.group);
  const geo={};const add=(m,g)=>(geo[m]??=[]).push(g);
  const UV={tile:2,wall:3.6,night:3.6,paper1:3.6,paper2:3.6,paper3:3.6,brick:2.4,plaster:3,wood:2.6,conc:3,check:2.6};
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
  for(const k in geo){const m=new T.Mesh(mergeGeometries(geo[k]),mats[k]);m.receiveShadow=true;m.castShadow=!['wood','conc','check','ceil','trim'].includes(k);m.matrixAutoUpdate=false;L.group.add(m)}

  const rect=(x,z,w,d,h)=>{const r={x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,h};L.rects.push(r);return r};
  const put=(n,x,z,ry=0,sh=true)=>{const o=models[n].clone(true);o.position.set(x,o.position.y,z);o.rotation.y=ry;o.traverse(m=>{if(m.isMesh){m.castShadow=sh;m.receiveShadow=true}});L.group.add(o);return o};
  const prop=(n,x,z,ry,w,d,h=1)=>{const s=Math.abs(Math.sin(ry))>.7;rect(x,z,s?d:w,s?w:d,h);return put(n,x,z,ry)};
  for(const [o,a,l,st,id] of DOORS){const d={o,a,l,id,lock:id=='exit'?true:false,open:0,ang:0,vel:0,x:o=='h'?(a+.5)*C:l*C,z:o=='h'?l*C:(a+.5)*C};
    d.obj=models.door.clone(true);d.obj.position.set(d.x,0,d.z);d.obj.rotation.y=o=='v'?Math.PI/2:0;if(id)d.obj.traverse(m=>{if(m.isMesh){m.material=m.material.clone();m.material.color.set(0xe08060)}});d.obj.traverse(m=>{if(m.isMesh){m.castShadow=m.receiveShadow=true}});
    d.leaf=d.obj.getObjectByName('Glass');d.q0=d.leaf.quaternion.clone();{const q=new T.Quaternion();let n=d.leaf;const ch=[];while(n!==d.obj){ch.unshift(n);n=n.parent}for(const k of ch)q.multiply(k.quaternion);d.axis=new T.Vector3(0,1,0).applyQuaternion(q.invert())}
    d.dir=st==3?1:-1;L.group.add(d.obj);
    d.rect=o=='h'?{x0:d.x-C/2,x1:d.x+C/2,z0:d.z-.08,z1:d.z+.08,d}:{z0:d.z-C/2,z1:d.z+C/2,x0:d.x-.08,x1:d.x+.08,d};L.doors.push(d)}
  L.door=id=>L.doors.find(d=>d.id==id);
  const vc=(g,v=.8)=>{g.setAttribute('color',new T.BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(v),3));return g};L.vc=vc;
  const box=(w,h,d,x,y,z,m,p=L.group)=>{const o=new T.Mesh(vc(new T.BoxGeometry(w,h,d)),m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;p.add(o);return o},cyl=(r,r2,h,x,y,z,m,p=L.group,n=24)=>{const o=new T.Mesh(vc(new T.CylinderGeometry(r,r2,h,n)),m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;p.add(o);return o};L.box=box;L.cyl=cyl;

  // ---- furniture: everything faces +z at rotation 0
  const M={},col=(c,r=.75,m=0)=>M[c+'_'+r+'_'+m]??=new T.MeshStandardMaterial({color:c,roughness:r,metalness:m,envMapIntensity:m?1.5:.5});L.col=col;
  const grp=(x,z,r,w,d,h)=>{const g=new T.Group();g.position.set(x,0,z);g.rotation.y=r;L.group.add(g);if(w){const s=Math.abs(Math.sin(r))>.7;rect(x,z,s?d:w,s?w:d,h)}return g};
  const rb=(g,w,h,d,x,y,z,m,r=.03)=>{const o=new T.Mesh(LITE?(Math.min(w,h,d)>.11&&Math.max(w,h,d)>.3?new RoundedBoxGeometry(w,h,d,1,Math.min(r,w/2.1,h/2.1,d/2.1)):new T.BoxGeometry(w,h,d)):new RoundedBoxGeometry(w,h,d,2,Math.min(r,w/2.1,h/2.1,d/2.1)),m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;g.add(o);return o};
  const cy=(g,a,b,h,x,y,z,m,n=18)=>{const o=new T.Mesh(new T.CylinderGeometry(a,b,h,LITE?Math.max(6,Math.min(n,Math.max(a,b)>.1?14:7)):n),m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;g.add(o);return o};
  const wd=col(0x7a4a2a,.6),wd2=col(0x4a2c1a,.6),white=col(0xe4e0d6,.35),steel=col(0xa8adb0,.3,.8),dark=col(0x1c1d20,.45),cream=col(0xd8c8a0,.6);
  const text=(t,sub,w,h,bg,fg)=>{const c=document.createElement('canvas');c.width=512;c.height=512*h/w|0;const q=c.getContext('2d'),H_=c.height;q.fillStyle=bg;q.fillRect(0,0,512,H_);q.strokeStyle=fg;q.lineWidth=7;q.strokeRect(20,20,472,H_-40);q.fillStyle=fg;q.textAlign='center';const a=t.split('\n'),b=sub?sub.split('\n'):[];let fs=112;const fit=(l,f)=>{q.font=`700 ${f}px Tj,sans-serif`;return Math.max(...l.map(x=>q.measureText(x).width))};while(fit(a,fs)>430&&fs>30)fs-=3;let f2=44;while(b.length&&fit(b,f2)>430&&f2>18)f2-=2;const tot=a.length*fs*.98+(b.length?b.length*f2*1.15+24:0);let y=(H_-tot)/2+fs*.8;q.font=`700 ${fs}px Tj,sans-serif`;for(const l of a){q.fillText(l,256,y);y+=fs*.98}y+=f2-fs*.8+24;q.font=`400 ${f2}px Tj,sans-serif`;for(const l of b){q.fillText(l,256,y);y+=f2*1.15}const tx=new T.CanvasTexture(c);tx.colorSpace=T.SRGBColorSpace;tx.anisotropy=4;L.tex.push(tx);return new T.MeshStandardMaterial({map:tx,roughness:.8})};L.tex=[];
  const PB=[['#efe3c8','#8c2f24'],['#24405f','#f3dfa6'],['#d9a63c','#2a2018'],['#3e6b50','#f4ecd4'],['#8c2f3c','#f6e6c6']];let pn=0;
  const f={
   put(n,x,z,r,w,d,h){return prop(n,x,z,r,w,d,h)},bed(x,z,r){const g=grp(x,z,r,1.25,2.1,.6);rb(g,1.2,.3,2.05,0,.28,0,wd2);rb(g,1.16,.24,2,0,.5,0,white,.09);rb(g,1.2,.13,1.35,0,.63,.34,col([0x5b7fb0,0xa8483a,0x6a8a5a][(x|0)%3],.95),.06);rb(g,.8,.16,.4,0,.68,-.72,cream,.08);rb(g,1.25,1.1,.09,0,.55,-1.02,wd)},
   counter(x,z,r,w){const g=grp(x,z,r,w,.65,.95);rb(g,w,.86,.6,0,.43,0,col(0x6f8f86,.6),.015);rb(g,w+.05,.05,.66,0,.9,0,cream,.015);for(let i=0;i<w/.6-.5;i++){const a=-w/2+.3+i*w/Math.round(w/.6);rb(g,.5,.68,.02,a+.02,.45,.305,col(0x7fa197,.55),.01);rb(g,.12,.02,.03,a+.02,.72,.325,steel,.008)}rb(g,.5,.03,.38,w*.28,.925,0,steel,.01);const t=cy(g,.015,.015,.28,w*.28,1.05,-.2,steel);for(const s of[-.3,0])cy(g,.06,.05,.1,w*-.25+s*.8,.97,-.12,col([0xb6402c,0x2f6fb3][s?1:0],.3))},
   fridge(x,z,r){const g=grp(x,z,r,.8,.75,1.9);rb(g,.78,1.85,.68,0,.93,0,white,.07);rb(g,.74,.015,.02,0,1.25,.345,dark,.005);for(const y of[1.45,.95])rb(g,.03,.34,.05,-.3,y,.37,steel,.014);rb(g,.1,.1,.06,.25,1.05,.36,col(0xc09030,.3,.8))},
   stove(x,z,r){const g=grp(x,z,r,.75,.68,.95);rb(g,.72,.9,.64,0,.45,0,white,.03);rb(g,.55,.42,.02,0,.42,.325,dark);for(const a of[-.17,.17])for(const b of[-.14,.14])cy(g,.095,.095,.015,a,.91,b,dark);cy(g,.15,.13,.2,-.17,1.01,-.14,steel);rb(g,.72,.16,.06,0,.98,-.3,white)},
   table(x,z,r,w,d,h=.76){const g=grp(x,z,r,w,d,h);rb(g,w,.05,d,0,h-.025,0,wd,.02);for(const a of[-1,1])for(const b of[-1,1])rb(g,.07,h-.05,.07,a*(w/2-.07),(h-.05)/2,b*(d/2-.07),wd2,.01)},
   chair(x,z,r){const g=grp(x,z,r,.46,.46,.5);rb(g,.44,.06,.44,0,.46,0,wd,.03);for(const a of[-1,1])for(const b of[-1,1])cy(g,.02,.016,.45,a*.18,.22,b*.18,wd2,8);rb(g,.42,.5,.04,0,.76,-.2,wd,.03)},
   bath(x,z,r){const g=grp(x,z,r,1.9,.85,.6);for(const[a,b,c,d]of[[1.85,.14,0,.34],[1.85,.14,0,-.34],[.14,.8,.86,0],[.14,.8,-.86,0]])rb(g,a,.56,b,c,.3,d,white,.06);rb(g,1.7,.1,.7,0,.12,0,white);const wa=new T.Mesh(new T.PlaneGeometry(1.6,.58),col(0x8fc4d0,.05));wa.rotation.x=-PI/2;wa.position.y=.4;g.add(wa);for(let i=0;i<26;i++){const b=new T.Mesh(new T.SphereGeometry(.04+rng()*.06,8,6),white);b.position.set((rng()-.5)*1.5,.42,(rng()-.5)*.5);g.add(b)}cy(g,.02,.02,.25,-.7,.7,-.3,steel)},
   toilet(x,z,r){const g=grp(x,z,r,.5,.75,.5);rb(g,.44,.36,.2,0,.62,-.24,white,.04);const b=cy(g,.2,.13,.4,0,.2,.08,white);b.scale.z=1.25;const s=cy(g,.215,.215,.035,0,.42,.08,col(0xb6402c,.4));s.scale.z=1.25},
   sink(x,z,r){const g=grp(x,z,r,.55,.45,.9);rb(g,.55,.16,.42,0,.82,0,white,.06);cy(g,.06,.09,.75,0,.37,-.03,white);const m=new T.Mesh(new T.PlaneGeometry(.5,.7),col(0xaebcc4,.05,1));m.position.set(0,1.6,-.23);g.add(m)},
   sofa(x,z,r,w=2){const g=grp(x,z,r,w,.9,.9),c=col(0x7c3a34,.95);rb(g,w,.34,.85,0,.27,0,c,.08);rb(g,w,.6,.24,0,.62,-.32,c,.11);for(const a of[-1,1])rb(g,.24,.55,.85,a*(w/2-.11),.4,0,c,.11);const n=w>1.2?2:1;for(let i=0;i<n;i++)rb(g,(w-.5)/n-.02,.16,.6,(i-(n-1)/2)*(w-.5)/n,.5,.08,col(0x8e463e,.95),.07)},
   armchair(x,z,r){f.sofa(x,z,r,1.05)},
   tv(x,z,r){const g=grp(x,z,r,1.1,.5,1);rb(g,1.1,.45,.45,0,.23,0,wd);rb(g,.82,.62,.45,0,.78,0,wd2,.06);const t=text('NO\nSIGNAL','but it is watching you',.66,.46,'#26343a','#a8d8c8');t.emissive=new T.Color(0x9ab8b0);t.emissiveMap=t.map;t.emissiveIntensity=.55;const s=new T.Mesh(new T.PlaneGeometry(.62,.44),t);s.position.set(-.05,.8,.23);g.add(s);for(const a of[-1,1]){const k=cy(g,.006,.006,.5,a*.1,1.3,0,steel,6);k.rotation.z=-a*.5}},
   rug(x,z,w,d,c){const g=grp(x,z,0);const o=(a,b,y,m)=>{const p=new T.Mesh(new T.PlaneGeometry(a,b),m);p.rotation.x=-PI/2;p.position.y=y;p.receiveShadow=true;g.add(p)};o(w,d,.004,col(c,1));o(w-.22,d-.22,.0065,col(0xd8c8a0,1));o(w-.32,d-.32,.009,col(c,1))},
   plant(x,z){const g=grp(x,z,0,.45,.45,1);cy(g,.2,.15,.36,0,.18,0,col(0xa85a38,.8));const lf=new T.ConeGeometry(.07,.85,5);lf.translate(0,.42,0);for(let i=0;i<13;i++){const m=new T.Mesh(lf,col(i%2?0x3e6b3a:0x557f42,.8));m.position.y=.34;m.rotation.set(.25+rng()*.6,i*2.4,0,'YXZ');m.scale.set(1,.7+rng()*.5,.25);m.castShadow=true;g.add(m)}},
   lampstand(x,z){const g=grp(x,z,0,.35,.35,1.6);cy(g,.15,.16,.03,0,.015,0,dark);cy(g,.015,.015,1.45,0,.75,0,steel,8);const s=cy(g,.13,.22,.28,0,1.5,0,new T.MeshStandardMaterial({color:0xe8d0a0,emissive:0xffb860,emissiveIntensity:.55}))},
   books(x,z,r,w,bin){const g=grp(x,z,r,w,.36,2.2);for(const s of[-1,1])rb(g,.05,2.2,.34,s*w/2,1.1,0,wd2,.01);for(let i=0;i<6;i++)rb(g,w,.04,.34,0,.06+i*.42,0,wd2,.01);rb(g,w,2.2,.02,0,1.1,-.16,wd2,.005);const P=[0x7c2f2a,0x2f4f6f,0x8a6a2c,0x3e5f48,0x5a3a5f,0xb89a68],n=w*5*17|0;const I=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshStandardMaterial({roughness:.8}),n),o=new T.Object3D(),c=new T.Color();let k=0;for(let j=0;j<5;j++){let a=-w/2+.06;while(a<w/2-.09&&k<n){if(rng()<.06){a+=.12;continue}const t=.028+rng()*.035,h=.22+rng()*.12;o.position.set(a+t/2,.085+j*.42+h/2,.02+rng()*.03);o.scale.set(t,h,.2);o.rotation.z=rng()<.06?-.14:0;o.updateMatrix();I.setMatrixAt(k,o.matrix);I.setColorAt(k++,c.set(bin?0xcabf9e:P[rng()*6|0]));a+=t+.004}}I.count=k;I.receiveShadow=true;g.add(I)},
   files(x,z){const g=grp(x,z,0,1.5,.55,1.4);for(let i=0;i<3;i++){rb(g,.48,1.35,.52,-.5+i*.5,.68,0,col(0x7f8a84,.5,.3),.015);for(let j=0;j<4;j++){rb(g,.43,.28,.02,-.5+i*.5,.2+j*.32,.265+(rng()<.15?.1:0),col(0x929e97,.5,.3),.008);rb(g,.12,.025,.03,-.5+i*.5,.26+j*.32,.29,steel,.008)}}},
   desk(x,z,r){const g=grp(x,z,r,1.5,.75,.8);rb(g,1.5,.05,.75,0,.75,0,cream,.015);for(const s of[-1,1])rb(g,.05,.72,.7,s*.72,.36,0,steel,.01);rb(g,.5,.36,.04,-.1,1.07,-.15,dark);const sc=new T.Mesh(new T.PlaneGeometry(.45,.3),new T.MeshStandardMaterial({color:0x10202a,emissive:[0x2a6a8a,0x0a1418,0x3a7a5a][rng()*3|0],emissiveIntensity:.6}));sc.position.set(-.1,1.08,-.128);g.add(sc);rb(g,.06,.14,.05,-.1,.84,-.16,dark);rb(g,.42,.02,.15,-.1,.785,.12,dark,.008);cy(g,.035,.03,.09,.35,.82,.08,col([0xb6402c,0x2f6fb3,0xe0a92e][rng()*3|0],.4));rb(g,.2,.03,.28,.55,.79,-.05,white,.005);const c=grp(0,0,0);L.group.remove(c);const cz=.68;rb(g,.44,.08,.42,0,.47,cz,dark,.04);rb(g,.42,.5,.07,0,.8,cz+.2,dark,.04);cy(g,.025,.025,.35,0,.25,cz,steel,8);for(let i=0;i<5;i++){const l=rb(g,.04,.03,.26,Math.sin(i*1.257)*.12,.05,cz+Math.cos(i*1.257)*.12,dark,.01);l.rotation.y=i*1.257}const s=Math.sin(r),q=Math.cos(r);rect(x+s*cz,z+q*cz,.5,.5,.5)},
   copier(x,z,r){const g=grp(x,z,r,.9,.7,1.1);rb(g,.88,.95,.66,0,.48,0,white,.04);rb(g,.8,.1,.56,0,1.02,0,dark,.03);rb(g,.3,.03,.22,.6,.7,0,white,.01);for(let i=0;i<3;i++)rb(g,.7,.16,.02,0,.18+i*.2,.335,col(0xb8b4a8,.5),.01);rb(g,.16,.02,.1,.28,1.075,.18,new T.MeshStandardMaterial({color:0x203020,emissive:0x40ff70,emissiveIntensity:.5}),.005)},
   cooler(x,z,r){const g=grp(x,z,r,.4,.4,1.3);rb(g,.34,.9,.34,0,.45,0,white,.04);cy(g,.14,.14,.38,0,1.12,0,new T.MeshStandardMaterial({color:0x7fc0e0,roughness:.05,transparent:true,opacity:.6}));rb(g,.2,.02,.1,0,.68,.2,dark,.006)},
   whiteboard(x,y,z,r,t){const m=new T.Mesh(new T.PlaneGeometry(2.2,1.2),text(t,'',2.2,1.2,'#eef0ee','#24405f'));m.position.set(x,y,z);m.rotation.y=r;m.receiveShadow=true;L.group.add(m)},
   picture(x,y,z,r,t,s){const[b,c]=PB[pn++%5];const m=new T.Mesh(new T.PlaneGeometry(.95,.75),text(t,s,.95,.75,b,c));m.position.set(x,y,z);m.rotation.set(0,r,(rng()-.5)*.07);m.receiveShadow=true;L.group.add(m)},
   vending(x,z,r){const g=grp(x,z,r,1,.8,1.9);rb(g,.98,1.9,.76,0,.95,0,col(0x9a2f28,.35),.04);const s=new T.Mesh(new T.PlaneGeometry(.62,1.2),new T.MeshStandardMaterial({color:0x181410,emissive:0xffe0b0,emissiveIntensity:.18}));s.position.set(-.12,1.15,.385);g.add(s);for(let i=0;i<20;i++)rb(g,.08,.14,.03,-.36+(i%5)*.12,.7+(i/5|0)*.27,.4,col([0xe0a92e,0x2f6fb3,0x4f8a4a,0xd8c8a0][i*7%4],.5),.01);rb(g,.1,.16,.03,.34,1.2,.385,steel,.01)},
   reception(x,z,r){const g=grp(x,z,r,2.4,.7,1.1);rb(g,2.4,1.05,.6,0,.53,0,wd,.03);rb(g,2.5,.05,.72,0,1.08,0,wd2,.015);const b=cy(g,.06,.07,.05,.5,1.13,.1,steel);cy(g,.012,.012,.03,.5,1.17,.1,steel);rb(g,.3,.04,.4,-.4,1.12,0,white,.01)},
   shredder(x,z,r){const g=grp(x,z,r,.6,.5,.9);rb(g,.56,.7,.46,0,.35,0,dark,.03);rb(g,.58,.2,.48,0,.8,0,steel,.03);rb(g,.4,.012,.03,0,.905,0,col(0,1),.003);for(let i=0;i<16;i++){const p=rb(g,.012,.3+rng()*.25,.002,-.2+i*.027,.3,.24+rng()*.03,white,.001);p.rotation.z=(rng()-.5)*.3}const t=new T.Mesh(new T.PlaneGeometry(.5,.16),text('FEED ME','',.5,.16,'#a8392c','#f6e6c6'));t.position.set(0,.8,.245);g.add(t)},
   washer(x,z,r){const g=grp(x,z,r,.8,.72,1);rb(g,.78,.98,.68,0,.49,0,white,.04);const t=new T.Mesh(new T.TorusGeometry(.22,.035,10,28),steel);t.position.set(0,.5,.345);g.add(t);const w=new T.Mesh(new T.CircleGeometry(.21,24),col(0x1c2a34,.05));w.position.set(0,.5,.346);g.add(w);rb(g,.7,.12,.02,0,.89,.34,col(0xb8b4a8,.5),.01)},
   basket(x,z){const g=grp(x,z,0,.6,.5,.5);rb(g,.58,.45,.45,0,.23,0,cream,.05);for(let i=0;i<7;i++)rb(g,.22,.08,.2,(rng()-.5)*.35,.47+rng()*.08,(rng()-.5)*.25,col([0xb6402c,0x2f6fb3,0xe4e0d6][i%3],.95),.03).rotation.set(rng(),rng()*3,0)},
   stand(x,z){const g=grp(x,z,0,.45,.45,.55);rb(g,.44,.54,.42,0,.27,0,wd,.02);rb(g,.1,.02,.03,0,.36,.22,steel,.008)},
   coffin(x,z,r){const g=grp(x,z,r,.8,2,.6);rb(g,.75,.5,1.95,0,.25,0,wd2,.05);const l=rb(g,.79,.07,2,.12,.55,0,wd,.03);l.rotation.y=.12;rb(g,.06,.03,.6,.12,.6,-.3,steel,.01).rotation.y=.12;rb(g,.3,.03,.06,.1,.6,-.42,steel,.01).rotation.y=.12},
   globe(x,z){const g=grp(x,z,0,.45,.45,.9);cy(g,.03,.2,.6,0,.3,0,wd2);const s=new T.Mesh(new T.SphereGeometry(.24,22,16),col(0x3e6b80,.4));s.position.y=.8;s.castShadow=true;g.add(s)},
   console(x,z,r){const g=grp(x,z,r,1.3,.4,.85);rb(g,1.3,.05,.4,0,.82,0,wd,.015);for(const s of[-1,1])rb(g,.06,.8,.34,s*.58,.4,0,wd2,.01);cy(g,.07,.1,.25,.3,.97,0,col(0x2f6fb3,.2));rb(g,.3,.1,.2,-.3,.9,0,dark)},
   shelfToys(x,z,r){const g=grp(x,z,r,2,.4,1.6);for(const s of[-1,1])rb(g,.05,1.6,.4,s,.8,0,wd,.01);for(let i=0;i<4;i++)rb(g,2,.04,.4,0,.06+i*.5,0,wd,.01);for(const[n,a,b]of[['teddy',-.6,1],['robot',.1,1],['teddy',.6,0],['train',-.5,0],['teddy',-.1,2],['jack',.65,2]]){const o=models[n].clone(true);o.position.set(a,.085+b*.5,0);o.scale.setScalar(.75);o.rotation.y=(rng()-.5);g.add(o)}},
   stack(x,z,bin){const g=grp(x,z,0,.4,.4,.5);let y=0;for(let i=0;i<7;i++){const h=.03+rng()*.04;rb(g,.22+rng()*.08,h,.3,(rng()-.5)*.06,y+h/2,(rng()-.5)*.06,col(bin?[0xe4e0d6,0xcabf9e][i%2]:[0x7c2f2a,0x2f4f6f,0x8a6a2c,0x3e5f48][i%4],.85),.006).rotation.y=rng();y+=h}},
   toys(x,z){const g=grp(x,z,0);for(let i=0;i<9;i++){const s=.1;rb(g,s,s,s,(rng()-.5)*1.3,.05,(rng()-.5)*1,col([0xb6402c,0x2f6fb3,0xe0a92e,0x4f8a4a][i%4],.5),.012).rotation.y=rng()*3}const b=new T.Mesh(new T.SphereGeometry(.13,20,14),col(0xb6402c,.35));b.position.set(.5,.13,.45);b.castShadow=true;g.add(b)},
   lamps(a,c=[1,.84,.6]){const tube=new T.CylinderGeometry(.02,.02,1.15,8);tube.rotateZ(PI/2);for(const[x,z,mode,rot=0,cc=c]of a){const g=new T.Group(),m=new T.MeshBasicMaterial({color:0});for(const s of[-.06,.06]){const t=new T.Mesh(tube,m);t.position.set(0,-.05,s);g.add(t)}g.add(new T.Mesh(new T.BoxGeometry(1.3,.06,.24),steel));g.position.set(x,RH-.35,z);g.rotation.y=rot;for(const s of[-.5,.5])cy(g,.008,.008,.35,s,.17,0,steel,5);L.group.add(g);L.lamps.push({x,y:RH-.5,z,mode,m,c:cc,v:0,seed:rng()*100})}}};
  const hide=([x,z,r])=>{const o=prop('cabinet',x,z,r,1,.6,2);L.lockers.push({x,z,r,obj:o,fx:x+Math.sin(r)*.85,fz:z+Math.cos(r)*.85})};
  J.hides.forEach(hide);J.build(f);
  // boomboxes: three per job, each on its own little table
  L.radios=J.radios.map(([x,z,r])=>{const g=grp(x,z,r,.6,.45,.9);rb(g,.58,.05,.42,0,.72,0,wd,.015);for(const a of[-1,1])for(const b of[-1,1])rb(g,.04,.7,.04,a*.24,.35,b*.16,wd2,.008);const o=new T.Group();o.position.y=.75;g.add(o);rb(o,.5,.24,.14,0,.13,0,col(0xb6402c,.4),.025);rb(o,.4,.02,.03,0,.31,0,steel,.008);const sp=[-1,1].map(s=>{const c=cy(o,.085,.085,.02,s*.15,.13,.07,dark);c.rotation.x=PI/2;const i=cy(o,.035,.035,.03,s*.15,.13,.075,steel);i.rotation.x=PI/2;return i});const led=new T.Mesh(new T.SphereGeometry(.014,8,6),new T.MeshBasicMaterial({color:0x40ff70}));led.position.set(0,.19,.075);o.add(led);return{x,z,y:.9,r,obj:o,sp,led,on:0,cool:0,fx:x+Math.sin(r)*1.5,fz:z+Math.cos(r)*1.5}});
  const inst=(g,m,n,f)=>{const I=new T.InstancedMesh(g,m,n),o=new T.Object3D(),c=new T.Color();for(let i=0;i<n;i++){f(o,i,c);o.updateMatrix();I.setMatrixAt(i,o.matrix);if(c.used)I.setColorAt(i,c)}I.receiveShadow=true;I.castShadow=n<200;L.group.add(I);return I};L.inst=inst;
  const spot=()=>{for(;;){const x=rng()*W*C,z=rng()*H*C;if(wallNear(x,z)<.16)continue;if(rng()>.3&&wallNear(x,z)>.8)continue;return[x,z]}};
  const pg=new T.PlaneGeometry(.21,.3,1,3);pg.rotateX(-PI/2);{const p=pg.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,Math.abs(p.getZ(i))*.06);pg.computeVertexNormals()}
  inst(pg,mats.paper,60,o=>{const[x,z]=spot();o.position.set(x,.006+rng()*.004,z);o.rotation.set(0,rng()*6.3,0)});
  // join everything that stands still, room by room; L.cells lists what to hide when its room is out of sight
  L.pack=()=>{const keep=new Set([...L.doors.map(d=>d.obj),...L.radios.map(r=>r.obj)]),shell=o=>o.parent==L.group&&o.isMesh&&!o.isInstancedMesh&&!o.matrixAutoUpdate;const at=o=>regionAt(o.position.x,o.position.z);
    for(const o of L.group.children)if(shell(o))o.material=toLite(o.material);for(const o of keep)o.traverse(m=>{if(m.material)m.material=toLite(m.material)});
    L.cells=flatten(L.group,o=>keep.has(o)||shell(o),at);L.group.traverse(o=>{if(o.isInstancedMesh)o.material=toLite(o.material)});
    const has=new Set(L.cells.map(c=>c[0]));for(const o of L.group.children)if(!has.has(o)&&!keep.has(o)&&o.matrixAutoUpdate&&!o.isInstancedMesh)L.cells.push([o,at(o)])};
  // navigation grid, .25 m
  const N=.25,NW=Math.round(W*C/N),NH=Math.round(H*C/N);const nav=new Uint8Array(NW*NH);
  L.rebuild=()=>{const R=L.rects.concat(L.doors.filter(d=>d.lock).map(d=>d.rect));for(let j=0;j<NH;j++)for(let i=0;i<NW;i++){const x=(i+.5)*N,z=(j+.5)*N;let b=0;for(const r of R){const dx=Math.max(r.x0-x,0,x-r.x1),dz=Math.max(r.z0-z,0,z-r.z1),d=Math.hypot(dx,dz);if(d<.33){b=1;break}if(d<.55)b=2}nav[j*NW+i]=b}
    // gaps behind furniture that nothing can walk into do not count as floor
    const seen=new Uint8Array(NW*NH),q=[(J.start[1]/N|0)*NW+(J.start[0]/N|0)];seen[q[0]]=1;while(q.length){const c=q.pop();for(const o of[1,-1,NW,-NW]){const k=c+o;if(k>=0&&k<NW*NH&&!seen[k]&&nav[k]!=1){seen[k]=1;q.push(k)}}}for(let i=0;i<nav.length;i++)if(!seen[i])nav[i]=1};L.rebuild();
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
