import * as T from 'three';import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {buildLevel,regionAt,NAMES,RH} from './level.js';import {Sound} from './audio.js';import {Enemy} from './enemy.js';
const $=i=>document.getElementById(i),clamp=T.MathUtils.clamp,lerp=T.MathUtils.lerp,PI=Math.PI;
const cfg=Object.assign({q:1,sens:1,vol:.9,inv:0,br:1},JSON.parse(localStorage.getItem('hw')||'{}'));const saveCfg=()=>localStorage.setItem('hw',JSON.stringify(cfg));
const S=new Sound();S.vol=cfg.vol;
const keys={},stick={x:0,y:0,id:null},lookD={x:0,y:0};
const P={x:2,z:3.3,y:1.62,yaw:PI,pitch:0,vx:0,vz:0,light:true,bat:100,crouch:false,run:false,stam:100,hp:100,hidden:null,caughtHiding:false,hx:0,hz:0,fuses:0,bob:0,roll:0,stepS:1};
const G={P,S,L:null,playing:false,time:0,mode:'load',shakeV:0,placed:0,power:false};window.__g=G;
G.shake=v=>{G.shakeV=Math.min(1.2,G.shakeV+v)};
const canvas=$('c');let R;
try{R=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',stencil:false})}catch(e){$('ltxt').textContent='This device does not support WebGL 2. Please update "Android System WebView" in the Play Store.';throw e}
R.outputColorSpace=T.LinearSRGBColorSpace;R.toneMapping=T.NoToneMapping;R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;R.info.autoReset=false;
const scene=new T.Scene();scene.background=new T.Color(0x010203);scene.fog=new T.FogExp2(0x020304,.055);
const cam=new T.PerspectiveCamera(72,2,.05,45);cam.rotation.order='YXZ';scene.add(cam);
// ---- lights
scene.add(new T.HemisphereLight(0x8fa6c0,0x3a3228,.17));
const flash=new T.SpotLight(0xfff0d8,0,28,.66,.6,2);flash.castShadow=true;flash.shadow.camera.near=.12;flash.shadow.camera.far=22;flash.shadow.bias=-.0006;flash.shadow.normalBias=.02;scene.add(flash,flash.target);
{const c=document.createElement('canvas');c.width=c.height=256;const q=c.getContext('2d');const g=q.createRadialGradient(128,128,0,128,128,128);for(const[a,b]of[[0,255],[.18,250],[.3,175],[.36,205],[.5,135],[.72,92],[.9,50],[1,0]])g.addColorStop(a,`rgb(${b},${b},${b})`);q.fillStyle=g;q.fillRect(0,0,256,256);q.globalAlpha=.07;q.strokeStyle='#000';for(let i=0;i<7;i++){q.lineWidth=2+i%3*3;q.beginPath();q.arc(128+Math.sin(i*2)*5,128+Math.cos(i*3)*5,16+i*15,0,7);q.stroke()}const t=new T.CanvasTexture(c);flash.map=t}
const bounce=new T.PointLight(0xffe6c8,0,6,2);scene.add(bounce);
const pts=[0,1].map(()=>{const l=new T.PointLight(0xd8f0e4,0,8.5,1.7);scene.add(l);return l});
// ---- post
const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{t:{value:null},time:{value:0},red:{value:0},dark:{value:1},white:{value:0},px:{value:new T.Vector2()},fear:{value:0},ex:{value:1.25}},
 vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`precision highp float;varying vec2 v;uniform sampler2D t;uniform float time,red,dark,white,fear,ex;uniform vec2 px;
 float h(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
 vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
 void main(){vec2 d=v-.5;float r=dot(d,d);vec2 u=v+d*r*(-.05+.05*fear);float ca=(.0035+.012*fear)*r*2.;
  vec3 c=vec3(texture2D(t,u+d*ca).r,texture2D(t,u).g,texture2D(t,u-d*ca).b);
  vec3 b=texture2D(t,u+px*vec2(3.,1.)).rgb+texture2D(t,u+px*vec2(-3.,-1.)).rgb+texture2D(t,u+px*vec2(-1.,3.)).rgb+texture2D(t,u+px*vec2(1.,-3.)).rgb;
  c+=max(b*.25-.55,0.)*.35;
  c=aces(c*ex);float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l)*vec3(.9,1.,1.04),c,.84);
  c*=1.-smoothstep(.12,.62,r)*(.75+.2*fear);c=pow(c,vec3(1./2.2));
  float g=h(v*731.+fract(time)*17.)-.5;c+=g*(.055+.05*fear)*(1.-l*.6);
  c=mix(c,vec3(.35,0.,0.)*(.4+l),red*smoothstep(.02,.4,r+red*.14));c=mix(c,vec3(1.),white);gl_FragColor=vec4(c*dark,1.);}`}));quad.frustumCulled=false;
const pScene=new T.Scene();pScene.add(quad);const pCam=new T.Camera(),pu=quad.material.uniforms;let rt,scale=1;
const Q=[{s:.62,sh:512,ms:0},{s:.85,sh:1024,ms:2},{s:1.15,sh:2048,ms:4}];
function resize(){const w=innerWidth,h=innerHeight,q=Q[cfg.q];const dpr=Math.min(devicePixelRatio||1,2)*.75;R.setPixelRatio(Math.min(devicePixelRatio||1,2)*(cfg.q?1:.75));R.setSize(w,h,false);const k=dpr*q.s*scale,W=Math.max(320,w*k|0),H=Math.max(180,h*k|0);rt?.dispose();rt=new T.WebGLRenderTarget(W,H,{type:R.extensions.has('EXT_color_buffer_float')||R.extensions.has('EXT_color_buffer_half_float')?T.HalfFloatType:T.UnsignedByteType,samples:q.ms});pu.t.value=rt.texture;pu.px.value.set(1/W,1/H);cam.aspect=w/h;cam.updateProjectionMatrix();if(flash.shadow.mapSize.x!=q.sh){flash.shadow.mapSize.set(q.sh,q.sh);flash.shadow.map?.dispose();flash.shadow.map=null}}
addEventListener('resize',resize);
// ---- dust in the beam
const dustN=420,dg=new T.BufferGeometry();{const a=new Float32Array(dustN*3);for(let i=0;i<a.length;i++)a[i]=Math.random()*7;dg.setAttribute('position',new T.BufferAttribute(a,3))}
const dust=new T.Points(dg,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{o:{value:new T.Vector3()},t:{value:0},lp:{value:flash.position},ld:{value:new T.Vector3()},i:{value:1},s:{value:400}},
 vertexShader:`uniform vec3 o,lp,ld;uniform float t,i,s;varying float a;void main(){vec3 p=position+vec3(sin(t*.11+position.y*3.)*.5,t*-.03+sin(t*.2+position.x*5.)*.1,cos(t*.09+position.x*2.)*.5);p=mod(p-o+3.5,7.)-3.5+o;vec3 d=p-lp;float l=length(d);float c=dot(d/l,ld);a=i*smoothstep(.87,.99,c)*min(1.,.9/(l*l+.35))*(.35+.65*fract(position.x*37.));vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=max(1.,s*.0032*(.6+fract(position.z*19.))/-m.z);}`,
 fragmentShader:'varying float a;void main(){vec2 d=gl_PointCoord-.5;float k=smoothstep(.5,.1,length(d));gl_FragColor=vec4(vec3(1.,.93,.8)*a*k*.55,1.);}'}));dust.frustumCulled=false;scene.add(dust);
// ---- loading
let done=0,total=1;const prog=()=>{done++;$('bar').style.width=(100*done/total)+'%'};
const tl=new T.TextureLoader(),gl=new GLTFLoader();
const tex=async(n,srgb)=>{const t=await tl.loadAsync('t/'+n+'.webp');t.wrapS=t.wrapT=T.RepeatWrapping;if(srgb)t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(8,R.capabilities.getMaxAnisotropy());prog();return t};
function norm(o,{h,w,ry=0,sx=1,sy=1,sz=1}){const g=new T.Group(),i=new T.Group();i.add(o);i.rotation.y=ry;i.updateMatrixWorld(true);let b=new T.Box3().setFromObject(i),z=b.getSize(new T.Vector3());const k=h?h/z.y:w/Math.max(z.x,z.z);i.scale.set(k*sx,k*sy,k*sz);i.updateMatrixWorld(true);b=new T.Box3().setFromObject(i);const c=b.getCenter(new T.Vector3());i.position.set(-c.x,-b.min.y,-c.z);g.add(i);return g}
let mats,models={},E1,E2,corpse;
async function load(){
  const sets=['paint','plaster','tile','floor','check','metal','rust'],ms=['zombie2','hazmat','bed','bed2','wheelchair','locker','cabinet','door','medcart','stretcher'];total=sets.length*3+ms.length+6;mats={};
  const jobs=[];
  for(const n of sets)jobs.push(Promise.all([tex(n+'_d',1),tex(n+'_n'),tex(n+'_a')]).then(([map,normalMap,a])=>{mats[n]=new T.MeshStandardMaterial({map,normalMap,roughnessMap:a,metalnessMap:n=='metal'||n=='rust'?a:null,metalness:n=='metal'||n=='rust'?.75:0,roughness:1,vertexColors:true,envMapIntensity:n=='floor'||n=='check'?.5:.25});if(n=='floor'||n=='check')mats[n].normalScale.setScalar(1.1)}));
  for(const n of['pool','splat','drag','text'])jobs.push(tex('b_'+n,1).then(map=>{map.wrapS=map.wrapT=T.ClampToEdgeWrapping;mats['b_'+n]=new T.MeshStandardMaterial({map,transparent:true,roughness:n=='pool'?.12:.4,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3})}));
  jobs.push(tex('paper',1).then(map=>{mats.paper=new T.MeshStandardMaterial({map,roughness:.95,side:T.DoubleSide})}));
  const raw={};for(const n of ms)jobs.push(gl.loadAsync('m/'+n+'.glb').then(g=>{raw[n]=g;prog()}));
  await Promise.all(jobs);
  mats.ceil=mats.plaster.clone();mats.ceil.color.set(0x9a9488);mats.trim=mats.metal.clone();mats.trim.color.set(0x4a4238);mats.trim.metalness=0;mats.dark=new T.MeshStandardMaterial({color:0x1a1a1c,roughness:.45,metalness:.5,vertexColors:true});mats.metal.color.set(0xa8b0a4);
  const pick=n=>raw[n].scene;
  models.bed=norm(pick('bed'),{w:2.05});models.bed2=norm(pick('bed2'),{w:2.0});models.wheelchair=norm(pick('wheelchair'),{h:1.12,ry:PI/2});models.locker=norm(pick('locker'),{h:2.1});models.cabinet=norm(pick('cabinet'),{h:2});models.medcart=norm(pick('medcart'),{h:1});models.stretcher=norm(pick('stretcher'),{w:1.95});
  {const d=pick('door'),g=new T.Group();d.scale.set(1.5/2.1,2.38/3.46,1.35);g.add(d);models.door=g;d.traverse(m=>{if(m.isMesh){m.material.color.set(0x9aa79a)}})}
  for(const n in raw)raw[n].scene.traverse(m=>{if(m.isMesh)for(const t of[m.material.map,m.material.normalMap])if(t)t.anisotropy=4});
  // environment: a dim room so metals have something to reflect
  const es=new T.Scene();es.background=new T.Color(0x0a0c0e);const em=new T.Mesh(new T.BoxGeometry(6,.1,1),new T.MeshBasicMaterial({color:0x8fa0a8}));em.position.y=4;es.add(em);const e2=em.clone();e2.position.set(5,1,3);es.add(e2);const pm=new T.PMREMGenerator(R);scene.environment=pm.fromScene(es,.05).texture;scene.environmentIntensity=.2;
  let sd=11;const rng=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};
  G.L=buildLevel(scene,mats,models,rng);
  const zm=raw.zombie2.scene;zm.scale.setScalar(.95);zm.traverse(m=>{if(m.isMesh){m.material.color.set(0xb5b0a6);m.material.vertexColors=true;m.material.roughness=.95;m.material.metalness=0;m.material.metalnessMap=null;m.material.onBeforeCompile=q=>{q.fragmentShader=q.fragmentShader.replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nmaterial.specularColor*=smoothstep(.06,.3,vColor.g);material.specularColorBlended*=smoothstep(.06,.3,vColor.g);material.specularF90*=smoothstep(.06,.3,vColor.g);')};m.material.envMapIntensity=.3;dress(m)}});
  E1=G.E1=new Enemy(zm,raw.zombie2.animations,{main:true,names:{walk:'step',run:'run',idle:'STATIK',attack:'ATACK2',scream:'STATIK2',feed:'FTAC4'},headName:'Bone006_2',walkSp:2.35,runSp:6.9,walkV:1.05,huntV:1.9,runV:3.95,runAt:2.6,hearing:1,sight:1,hitT:.34});
  const hz=raw.hazmat.scene;E2=G.E2=new Enemy(hz,raw.hazmat.animations,{main:false,hips:true,names:{walk:'Zombie_Walk_Root',idle:'Zombie_Idle',attack:'Zombie_Skill',scream:'Zombie_EnemySpotted',feed:'Zombie_Idle'},headName:'mixamorigHead_06',walkSp:.27,runSp:1,walkV:.5,huntV:.7,runV:1.05,runAt:99,hearing:.6,sight:.75,hitT:.9});
  scene.add(E1.root,E2.root);G.onSpotted=e=>{if(!e.main){S.scream({x:e.x,z:e.z,y:1.6},.6);if(['patrol','search','hunt','dormant'].includes(E1.state)){E1.last={x:P.x,z:P.z};E1.arr=0;E1.set('hunt')}}else S.stinger(.55)};
  buildItems();resize();reset(true);menuScene();
  if(R.compileAsync)await R.compileAsync(scene,cam);prog();
  $('load').classList.add('off');show('menu');G.mode='menu';last=performance.now();requestAnimationFrame(loop)}
// paint dark ragged trousers, grime and blood into vertex colours using the bind pose
function dress(m){const g=m.geometry,n=g.attributes.position.count,c=new Float32Array(n*3),p=new T.Vector3(),si=g.attributes.skinIndex,sw=g.attributes.skinWeight;
  const kind=m.skeleton.bones.map(b=>/^Bone_66|^Bone01[234][LR]/.test(b.name)?1:/^Bone01[56][LR]/.test(b.name)?2:/^Bone0(1[789]|2[0-9]|3[0-6])[LR]/.test(b.name)?3:0);
  for(let i=0;i<n;i++){p.fromBufferAttribute(g.attributes.position,i);const w=[0,0,0,0];for(let k=0;k<4;k++)w[kind[si.getComponent(i,k)]]+=sw.getComponent(i,k);const r=Math.sin(p.x*9+p.z*7)*Math.sin(p.y*8+p.x*5);let a=.78+.2*r,R=a,Gr=a*.97,B=a*.95;
    if(w[1]>.42+.1*r){const f=.04+.015*r;R=f;Gr=f*1.05;B=f*1.15}else if(w[2]>.5){R*=.4;Gr*=.34;B*=.3}else if(w[3]>.3){const k=Math.min(1,w[3]*1.3);R*=1-.55*k;Gr*=1-.92*k;B*=1-.92*k}
    c[i*3]=R;c[i*3+1]=Gr;c[i*3+2]=B}g.setAttribute('color',new T.BufferAttribute(c,3))}
// ---- items
const NOTES=[['Nurse log, 11 Nov','The lights failed again tonight. Maintenance pulled the main fuses and hid them around the building so nobody could open the front doors.\n\nFive of them. Put them back in the Electrical room, north-east corner, and the exit unlocks.\n\nDo not run unless you have to. It hears running.'],
 ['Torn page','Patient 9 stopped sleeping. Then he stopped blinking. He gets taller every night.\n\nHe does not see well in the dark. Switch the torch off, crouch, and he will walk right past you. I have seen it work twice.'],
 ['Staff notice','IN CASE OF AN INCIDENT: get inside a metal cabinet and stay there.\n\nMake sure it has not seen you climb in. Warren was seen climbing in.'],
 ['Hazmat team, last entry','Suit is breached. I can feel it moving under my skin. If you find me standing in the wash room, do not wake me.\n\nI will scream. He always comes when I scream.']];
let items=[];const itemG=new T.Group();scene.add(itemG);let mk={};
function buildItems(){const brass=new T.MeshStandardMaterial({color:0xc08a3a,metalness:.9,roughness:.3,emissive:0x3a2004,emissiveIntensity:.35}),glass=new T.MeshStandardMaterial({color:0xcfe8e4,metalness:0,roughness:.05,transparent:true,opacity:.35,emissive:0x77c8b0,emissiveIntensity:.12}),wire=new T.MeshBasicMaterial({color:0xffb060});
  mk.fuse=()=>{const g=new T.Group();const a=new T.Mesh(new T.CylinderGeometry(.028,.028,.16,16),glass),b=new T.Mesh(new T.CylinderGeometry(.032,.032,.05,16),brass),c=b.clone(),w=new T.Mesh(new T.CylinderGeometry(.003,.003,.16,5),wire);b.position.y=.095;c.position.y=-.095;g.add(a,b,c,w);b.castShadow=c.castShadow=true;return g};
  const bm=new T.MeshStandardMaterial({color:0x8a2016,roughness:.45,metalness:.3,emissive:0x2a0804}),bt=new T.MeshStandardMaterial({color:0xaaaaaa,metalness:.9,roughness:.3});
  mk.bat=()=>{const g=new T.Group();for(const x of[-.035,.035]){const a=new T.Mesh(new T.CylinderGeometry(.03,.03,.11,14),bm),b=new T.Mesh(new T.CylinderGeometry(.012,.012,.015,8),bt);a.position.set(x,.055,0);b.position.set(x,.117,0);a.castShadow=true;g.add(a,b)}return g};
  mk.note=()=>{const m=new T.Mesh(new T.PlaneGeometry(.21,.3),mats.paper);m.rotation.x=-PI/2;const g=new T.Group();g.add(m);return g}}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a}
function spawnItems(){itemG.clear();items=[];const D=G.L.desks,add=(k,d,o,x)=>{const g=mk[k]();const c=Math.cos(d.r),s=Math.sin(d.r);g.position.set(d.x+c*o,.775+(k=='fuse'?.032:.002),d.z-s*o);g.rotation.y=Math.random()*6;if(k=='fuse'){g.rotation.set(0,Math.random()*3,PI/2)}itemG.add(g);items.push({k,obj:g,x:g.position.x,z:g.position.z,y:.78,...x})};
  const by=shuffle(D.filter(d=>!['A','E'].includes(d.reg))),used=new Set(),F=[];for(const d of by)if(!used.has(d.reg)&&F.length<5){used.add(d.reg);F.push(d)}F.forEach(d=>add('fuse',d,.2));
  const rest=by.filter(d=>!F.includes(d));rest.slice(0,6).forEach(d=>add('bat',d,.1));
  add('note',D.find(d=>d.reg=='A'),-.1,{n:0});F.slice(0,2).forEach((d,i)=>add('note',d,-.25,{n:i+1}));add('note',D.find(d=>d.reg=='E'),0,{n:3})}
// ---- state
function reset(full){P.x=2;P.z=3.3;P.yaw=PI+.9;P.pitch=-.05;P.vx=P.vz=0;P.hp=100;P.stam=100;P.hidden=null;P.caughtHiding=false;P.crouch=false;P.light=true;P.bat=Math.max(P.bat,60);G.dead=0;G.win=0;G.tension=0;pu.red.value=0;pu.white.value=0;
  if(full){P.bat=100;P.fuses=0;G.placed=0;G.power=false;G.first=false;G.steps=0;G.L.breaker.children.filter(c=>c.userData.f).forEach(c=>G.L.breaker.remove(c));G.L.led.material.color.set(0xff1808);spawnItems();for(const d of G.L.doors){const o=[3,7,8,13,14].includes(G.L.doors.indexOf(d));d.open=o?1:0;d.ang=d.open;d.vel=0}
    E1.place(13,20.4,0);E1.set('dormant');E1.cur=null;E1.mix.stopAllAction();E2.place(22.9,13.6,2.4);E2.set('dormant');E2.cur=null;E2.mix.stopAllAction()}
  else{const far=P.x<18?[32,16.5]:[4,16.5];E1.place(...far,0);E1.set('patrol');E1.vis=0;if(E2.state!='dormant'){E2.place(27,16.5,0);E2.set('patrol')}}
  E1.wait=E2.wait=1;E1.vis=E2.vis=0;E1.seen=0;hud()}
function menuScene(){E1.place(9.7,7.75,-PI/2);E1.set('menu');E1.play('idle',0)}
const SCR=['menu','set','cred','note','pause','dead','win'];function show(n){for(const s of SCR)$(s).classList.toggle('on',s==n);$('hud').classList.toggle('on',n==null)}
function start(){S.init();goFull();reset(true);show(null);G.mode='play';G.playing=true;fade(1,0,2.2);say('You wake up in Ward 1. Something is moving in the building.',5);setTimeout(()=>G.mode=='play'&&say('Read the note on the desk.',4),5600)}
function goFull(){try{document.documentElement.requestFullscreen?.({navigationUI:'hide'})?.catch?.(()=>{})}catch{}}
let fv=0,ft=0,fr=1;function fade(a,b,t){fv=a;ft=b;fr=Math.abs(a-b)/t}
let sayT;function say(t,s=3){$('sub').textContent=t;$('sub').classList.add('on');clearTimeout(sayT);sayT=setTimeout(()=>$('sub').classList.remove('on'),s*1000)}
function hud(){$('fz').textContent=G.power?'RUN TO THE EXIT':G.placed+P.fuses<5?`Fuses ${G.placed+P.fuses}/5`:'Take the fuses to the Electrical room';$('batf').style.width=P.bat+'%';$('batf').style.background=P.bat<20?'#b3261a':'#cfc8b4'}
const buzz=v=>{try{navigator.vibrate?.(v)}catch{}};
// ---- interaction
let target=null;
function findTarget(){target=null;if(P.hidden){target={t:'leave',s:'Leave'};return}let best=.55;const fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw);const chk=(x,z,r,o,b=0)=>{const dx=x-P.x,dz=z-P.z,d=Math.hypot(dx,dz);if(d>r)return;const k=(dx*fx+dz*fz)/(d||1)-d*.12+b;if(k>best){best=k;target=o}};
  for(const i of items)chk(i.x,i.z,1.75,{t:'item',i,s:{fuse:'Take fuse',bat:'Take batteries',note:'Read note'}[i.k]},.35);
  for(const d of G.L.doors)chk(d.x,d.z,1.9,{t:d.exit?'exit':'door',d,s:d.exit?'Exit':d.open?'Close':'Open'});
  for(const l of G.L.lockers)chk(l.x,l.z,1.7,{t:'hide',l,s:'Hide'});
  if(!G.power)chk(31.5,.2,2,{t:'box',s:P.fuses?'Insert fuses':'Fuse box'},.1)}
function interact(){if(!G.playing||G.dead)return;const a=target;if(!a)return;buzz(12);
  if(a.t=='leave'){const l=P.hidden;P.hidden=null;P.x=l.fx;P.z=l.fz;S.door({x:l.x,z:l.z});E1.hear(G,P.x,P.z,3.5);return}
  if(a.t=='hide'){const l=a.l;P.caughtHiding=[E1,E2].some(e=>e.state=='chase'&&e.vis>.3&&e.seen<.7&&e.dist<9);P.hidden=l;P.hx=l.fx;P.hz=l.fz;P.x=l.x;P.z=l.z;P.yaw=l.r+PI;P.pitch=0;P.vx=P.vz=0;S.door({x:l.x,z:l.z});return}
  if(a.t=='door'){const d=a.d;d.open=d.open?0:1;d.vel=P.crouch?.6:1.6;const pos={x:d.x,z:d.z};if(P.run&&!d.open){d.vel=8;S.door(pos,true);noise(9)}else{S.door(pos);noise(P.crouch?2:5)}return}
  if(a.t=='exit'){if(G.power)win();else{S.locked({x:a.d.x,z:a.d.z});noise(7);say('Locked. The magnetic lock needs power.')}return}
  if(a.t=='box'){if(!P.fuses){say(`The fuse box is missing ${5-G.placed} fuse${G.placed==4?'':'s'}.`);S.locked({x:31.5,z:.2});return}
    const n=P.fuses;P.fuses=0;for(let i=0;i<n;i++)setTimeout(()=>{const f=mk.fuse();f.scale.set(1.6,1.65,1.6);f.userData.f=1;if(G.placed>4)return;f.position.copy(G.L.slots[G.placed]);G.L.breaker.add(f);G.placed++;S.pickup();S.click();buzz(25);hud();if(G.placed==5)setTimeout(power,700)},i*450);return}
  const i=a.i;if(i.k=='note'){S.paper();$('nt').textContent=NOTES[i.n][0];$('nb').textContent=NOTES[i.n][1];G.playing=false;G.mode='note';show('note');return}
  itemG.remove(i.obj);items.splice(items.indexOf(i),1);S.pickup();
  if(i.k=='bat'){P.bat=Math.min(100,P.bat+45);say('Torch recharged.',2)}
  else{P.fuses++;const n=G.placed+P.fuses;say(n<5?`Fuse ${n} of 5.`:'That is all five. Get them to the Electrical room.',3);
    if(n==1){setTimeout(()=>{S.scream({x:P.x+9,z:P.z+9,y:2},.7);G.blackout=2.6;G.shake(.25)},1400);if(E1.state=='dormant'){setTimeout(()=>{if(E1.state=='dormant')E1.set('patrol')},3200)}}
    if(n==3&&E2.state=='dormant')setTimeout(()=>{if(E2.state!='dormant')return;E2.set('patrol');S.moan({x:E2.x,z:E2.z},1);say('Something else just woke up.',3)},2500);
    if(n==5)E1.hear(G,P.x,P.z,30)}
  hud()}
function noise(v){E1.hear(G,P.x,P.z,v);E2.hear(G,P.x,P.z,v)}
function power(){G.power=true;G.L.led.material.color.set(0x30ff50);S.power();G.shake(.4);buzz([60,40,120]);hud();say('The power is back. The front doors are open. RUN.',4);setTimeout(()=>{if(E1.state=='dormant')E1.set('patrol');E1.last={x:31.5,z:3};E1.vis=0;E1.set('hunt');S.scream({x:E1.x,z:E1.z,y:2},1)},1600)}
G.hurt=e=>{if(G.dead||G.win||!G.playing)return;if(P.caughtHiding&&P.hidden){die(e);return}P.hp-=e.main?55:35;S.hit();buzz([80,30,80]);G.shake(.9);pu.red.value=1;P.roll+=(Math.random()<.5?-1:1)*.22;const a=Math.atan2(P.x-e.x,P.z-e.z);P.vx+=Math.sin(a)*3.4;P.vz+=Math.cos(a)*3.4;if(P.hp<=0)die(e)};
function die(e){G.dead=.001;G.killer=e;S.jump();buzz([300,60,500]);P.light=true;$('hud').classList.remove('on');if(P.hidden){P.x=P.hx;P.z=P.hz;P.hidden=null}
  const fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw);let yaw=P.yaw;if(!G.L.free(P.x+fx*.9,P.z+fz*.9)){for(let i=1;i<9;i++){const a=P.yaw+i*PI/4;if(G.L.free(P.x-Math.sin(a)*.95,P.z-Math.cos(a)*.95)){yaw=a;break}}}
  P.yaw=yaw;const r=e.main?.86:.74;e.place(P.x-Math.sin(yaw)*r,P.z-Math.cos(yaw)*r,yaw);e.state='kill';e.play(e.main?'idle':'scream',.05,false,e.main?2.6:2)}
function win(){G.win=.001;G.playing=false;S.door({x:18,z:24});$('hud').classList.remove('on')}
// ---- player
let sens=.0042;
function player(dt){let mx=stick.x+(keys.KeyD?1:0)-(keys.KeyA?1:0),my=stick.y+(keys.KeyS?1:0)-(keys.KeyW?1:0);let m=Math.hypot(mx,my);if(m>1){mx/=m;my/=m;m=1}
  P.yaw-=lookD.x*sens*cfg.sens;P.pitch=clamp(P.pitch-lookD.y*sens*.85*cfg.sens*(cfg.inv?-1:1),-1.25,1.25);const lx=lookD.x;lookD.x=lookD.y=0;
  if(P.hidden){const a=Math.atan2(Math.sin(P.yaw-P.hidden.r-PI),Math.cos(P.yaw-P.hidden.r-PI));P.yaw=P.hidden.r+PI+clamp(a,-.5,.5);P.pitch=clamp(P.pitch,-.35,.35);m=0;mx=my=0}
  const wantRun=(P.run||keys.ShiftLeft)&&m>.3&&my<.3&&!P.crouch;if(P.stam<=0)P.tired=true;if(P.stam>28)P.tired=false;const run=wantRun&&!P.tired;
  P.stam=clamp(P.stam+(run?-15:m<.1?16:10)*dt,0,100);const sp=(run?4.05:P.crouch?1.05:2.0)*(P.hp<50?.93:1)*(my>.3?.75:1);
  const s=Math.sin(P.yaw),c=Math.cos(P.yaw),tx=(mx*c+my*s)*sp,tz=(-mx*s+my*c)*sp;const k=1-Math.exp(-dt*(m>.05?(run?5:8):10));P.vx+=(tx-P.vx)*k;P.vz+=(tz-P.vz)*k;
  if(!P.hidden){const ox=P.x,oz=P.z;P.x+=P.vx*dt;P.z+=P.vz*dt;G.L.collide(P,.27);if(dt>0){P.sp=Math.hypot(P.x-ox,P.z-oz)/dt}}else P.sp=0;
  const v=P.sp,stride=run?1.35:P.crouch?.62:.82;P.amp=lerp(P.amp||0,Math.min(1,v/1.6),Math.min(1,dt*7));const pb=P.bob;P.bob+=v*dt/stride;
  if(Math.floor(P.bob)!=Math.floor(pb)&&v>.25){P.stepS*=-1;S.step({g:run?.75:P.crouch?.09:.34,p:run?1.15:1});noise(run?11:P.crouch?.9:3.6);P.land=run?1:.5}
  P.land=Math.max(0,(P.land||0)-dt*6);
  // camera: weight shift, heel-strike dip, lean into turns, breathing
  const ph=P.bob*PI,a=P.amp*(run?1.7:P.crouch?.7:1);const br=Math.sin(G.time*(1.5+(100-P.stam)*.03))*(.006+.012*(1-P.stam/100));
  const eye=P.hidden?1.55:P.crouch?.92:1.62;P.y=lerp(P.y,eye,1-Math.exp(-dt*7));const side=Math.sin(ph)*.026*a,up=-(Math.abs(Math.cos(ph))**1.6)*.045*a+br-P.land*.012;
  const lean=-(mx*.016+clamp(lx*.0009,-.03,.03))-Math.sin(ph)*.0085*a;P.roll=lerp(P.roll,lean,1-Math.exp(-dt*6));
  const sh=G.shakeV*G.shakeV,t=G.time*31;cam.position.set(P.x+c*side,P.y+up+Math.sin(t*1.3)*.02*sh,P.z-s*side);
  if(P.hidden){const r=P.hidden.r;cam.position.x+=Math.sin(r)*.33;cam.position.z+=Math.cos(r)*.33}
  cam.rotation.set(P.pitch+Math.sin(ph*2)*.0045*a+Math.sin(t)*.03*sh-P.land*.006+br*.4,P.yaw+Math.sin(ph)*.005*a+Math.cos(t*.9)*.03*sh,P.roll+Math.sin(t*.7)*.03*sh);
  const fov=72+(run?5:0)*P.amp;if(Math.abs(cam.fov-fov)>.05){cam.fov=lerp(cam.fov,fov,dt*4);cam.updateProjectionMatrix()}
  P.hp=Math.min(100,P.hp+dt*2.4);
  const rate=P.stam<45?1.05:E1.state=='chase'?1.3:3.6;G.br=(G.br||0)+dt;if(G.br>rate){G.br=0;G.inn=!G.inn;S.breath(G.inn,P.stam<45?.55:E1.state=='chase'?.4:.13)}
  if(P.light){P.bat=Math.max(0,P.bat-dt*.36);if(P.bat<=0){P.light=false;S.click();say('The torch is dead. Find batteries.')}}}
// ---- torch: lags behind the head like a hand-held light
const aim=new T.Quaternion(),tmp=new T.Vector3(),fwd=new T.Vector3(),right=new T.Vector3(),hand=new T.Vector3();let fI=0,fk=1;
function torch(dt){aim.slerp(cam.quaternion,1-Math.exp(-dt*11));fwd.set(0,0,-1).applyQuaternion(aim);right.set(1,0,0).applyQuaternion(cam.quaternion);const a=P.amp||0,ph=P.bob*PI;
  hand.copy(cam.position).addScaledVector(right,.2+Math.sin(ph)*.012*a).addScaledVector(fwd,.1);hand.y-=.2+Math.sin(ph*2)*.012*a;
  if(P.hidden){hand.copy(cam.position)}
  flash.position.copy(hand);tmp.copy(cam.position).addScaledVector(fwd,7);tmp.y+=Math.sin(ph*2+.6)*.05*a;tmp.x+=right.x*Math.sin(ph)*.06*a;tmp.z+=right.z*Math.sin(ph)*.06*a;flash.target.position.copy(tmp);flash.target.updateMatrixWorld();
  const near=E1.dist<6&&E1.state!='dormant'&&E1.state!='off';if(Math.random()<dt*(near?2.5:P.bat<15?3:.12))fk=.15+Math.random()*.4;fk=Math.min(1,fk+dt*9);
  const on=P.light&&G.mode!='menu'?1:0;const hl=Math.hypot(fwd.x,fwd.z)||1e-3;let hd=G.L.ray(hand.x,hand.z,fwd.x/hl,fwd.z/hl,12)/hl;if(fwd.y<-.01)hd=Math.min(hd,hand.y/-fwd.y);if(fwd.y>.01)hd=Math.min(hd,(RH-hand.y)/fwd.y);
  for(const e of[E1,E2])if(e.root.visible){const dx=e.x-hand.x,dz=e.z-hand.z,q=Math.hypot(dx,dz);if(q<hd&&(dx*fwd.x+dz*fwd.z)/(q*hl)>.86)hd=Math.max(.35,q-.2)}
  const want=on*lerp(11,120,clamp(hd/4.5,0,1))*fk;fI=on?lerp(fI,want,Math.min(1,dt*14)):lerp(fI,0,Math.min(1,dt*40));flash.intensity=G.dead?30*(Math.random()<.14?.2:1):fI;
  const k=Math.max(.35,hd-.45);bounce.position.copy(hand).addScaledVector(fwd,k);bounce.intensity=lerp(bounce.intensity,on*fk*clamp(2.6/(1+hd*.55),0,2)*1.25,Math.min(1,dt*10));
  const u=dust.material.uniforms;u.o.value.copy(cam.position);u.t.value=G.time;u.ld.value.copy(fwd);u.i.value=fI/60;u.s.value=rt.height}
// ---- lamps
function lamps(dt){const t=G.time;G.blackout=Math.max(0,(G.blackout||0)-dt);for(const l of G.L.lamps){let v=0;const q=l.mode==1?1:0;if(G.power)v=(Math.sin(t*1.7+l.seed)+Math.sin(t*23+l.seed*3)>1.35)?.15:1;else if(l.mode==2)v=.5+.05*Math.sin(t*9+l.seed);else if(q){const a=Math.sin(t*1.1+l.seed)+Math.sin(t*2.7+l.seed*2);v=a>.35?(Math.sin(t*37+l.seed)+Math.sin(t*53)>-.3?1:.1):a>.1?(Math.random()<.25?.7:0):0}
    if(G.blackout>0)v=0;if(G.mode=='menu'&&l.x==9)v=Math.sin(t*1.3)+Math.sin(t*3.1)>-1.1?(Math.random()<.04?.3:1):.05;const near=Math.hypot(l.x-E1.x,l.z-E1.z)<3.2&&!['dormant','menu'].includes(E1.state);if(near&&v)v*=Math.random()<.5?.12:.9;
    if(v>.6&&l.v<.2&&G.mode=='play'&&Math.hypot(l.x-P.x,l.z-P.z)<8&&Math.random()<.4)S.buzz({x:l.x,y:2.7,z:l.z});l.v=v;l.m.color.setRGB(.9*v*1.8+.02,1.0*v*1.8+.02,.92*v*1.8+.02);const rg=regionAt(cam.position.x,cam.position.z);l.d=Math.hypot(l.x-cam.position.x,l.z-cam.position.z)+(v<.03?50:0)+(regionAt(l.x,l.z)==rg?0:9)}
  const so=[...G.L.lamps].sort((a,b)=>a.d-b.d);pts.forEach((p,i)=>{const l=so[i];p.position.set(l.x,l.y-.1,l.z);const f=regionAt(l.x,l.z)==regionAt(cam.position.x,cam.position.z)||G.L.los(l.x,l.z,cam.position.x,cam.position.z);p.intensity=f?l.v*11*clamp((17-l.d)/5,0,1):0})}
function doors(dt){for(const d of G.L.doors){if(d.exit){if(G.win){d.ang=Math.min(1,d.ang+dt*.7)}else continue}else{const diff=d.open-d.ang;if(Math.abs(diff)>.0005||Math.abs(d.v||0)>.001){const sp=d.vel||1.6;d.v=(d.v||0)+(diff*sp*9-(d.v||0)*(sp>4?4.5:5.5))*dt;d.ang+=d.v*dt;if(d.ang<0){d.ang=0;d.v*=-.25}if(d.ang>1.12){d.ang=1.12;d.v*=-.3}}}
  d.leaf.quaternion.copy(d.q0).multiply(Dq.setFromAxisAngle(d.axis,d.ang*1.62*d.dir))}}
const Dq=new T.Quaternion(),Da=new T.Vector3();
// ---- loop
let last=0,acc=0,fc=0,hudT=0,evT=6,hb=0;
function loop(now){requestAnimationFrame(loop);const raw=(now-last)/1000;last=now;if(raw>1||G.mode=='pause'||G.mode=='note'){if(G.mode!='menu'&&raw<=1)render();if(raw>1)return;if(G.mode=='pause'||G.mode=='note')return}step(Math.min(raw,.05));render();
  acc+=raw;if(++fc>=45){const ms=acc/fc*1000;if(G.mode=='play'&&!G.noAdapt){if(ms>36&&scale>.55){scale=Math.max(.55,scale-.1);resize()}else if(ms<18&&scale<1){scale=Math.min(1,scale+.05);resize()}}acc=fc=0;G.ms=ms}}
function step(dt){G.time+=dt;const t=G.time;pu.time.value=t;
  if(G.mode=='menu'){E1.pose(G,dt,false);cam.position.set(4.6+Math.sin(t*.13)*.25,1.5+Math.sin(t*.4)*.012,7.5+Math.sin(t*.1)*.15);cam.rotation.set(.02+Math.sin(t*.21)*.008,-PI/2+Math.sin(t*.17)*.03,Math.sin(t*.3)*.006);E2.root.visible=false;lamps(dt);torch(dt);doors(dt);pu.dark.value=.95;return}
  if(G.dead){G.dead+=dt;const e=G.killer,q=G.dead;(e===E1?E2:E1).root.visible=false;e.root.visible=true;e.pose(G,dt,false);const fx=-Math.sin(P.yaw),fz=-Math.cos(P.yaw),h=e.head.getWorldPosition(tmp),near=lerp(1.15,.5,clamp(q*q*9,0,1))-.07*clamp(q-.5,0,1);
    const cy=1.62;e.root.position.x+=P.x+fx*near-h.x;e.root.position.z+=P.z+fz*near-h.z;e.root.position.y+=(cy-.03-h.y)*clamp(q*7,0,1);e.root.updateMatrixWorld(true);
    const s=.05*Math.max(0,1.7-q);cam.position.set(P.x,lerp(P.y,cy,clamp(q*7,0,1)),P.z);cam.rotation.set(lerp(P.pitch,.06,clamp(q*9,0,1))+(Math.random()-.5)*s,P.yaw+(Math.random()-.5)*s,(Math.random()-.5)*s*2);
    aim.copy(cam.quaternion);torch(dt);flash.position.set(cam.position.x-fz*.1,cam.position.y-.3,cam.position.z+fx*.1);flash.target.position.set(P.x+fx*.5,1.66,P.z+fz*.5);flash.target.updateMatrixWorld();bounce.position.copy(cam.position).y-=.1;bounce.intensity=.1;flash.intensity=(Math.random()<.16?1:6.5);lamps(dt);pu.red.value=clamp(G.dead-.4,0,.9);pu.fear.value=1;pu.dark.value=G.dead>1.45?0:1;if(G.dead>2.6&&G.mode=='play'){G.mode='dead';G.playing=false;show('dead');S.tension(0)}return}
  if(G.win){G.win+=dt;P.yaw=lerpA(P.yaw,PI,dt*3);cam.position.x=lerp(cam.position.x,18,dt*1.5);cam.position.z=Math.min(23.4,cam.position.z+dt*(G.win>.9?.9:.1));cam.rotation.set(0,P.yaw,0);doors(dt);lamps(dt);torch(dt);pu.white.value=clamp((G.win-1)/2.2,0,1);S.tension(0);if(G.win>3.6&&G.mode=='play'){G.mode='win';show('win')}return}
  if(G.mode!='play')return;
  player(dt);doors(dt);if(G.playing){E1.update(G,dt);E2.update(G,dt)}torch(dt);lamps(dt);findTarget();
  const b=$('act');if(target){b.textContent=target.s;b.classList.add('on')}else b.classList.remove('on');$('slats').classList.toggle('on',!!P.hidden);
  const ch=E1.state=='chase'||E1.state=='attack',pr=clamp(1-(E1.dist-2)/11,0,1);const th=ch?.6+.4*pr:['hunt','search'].includes(E1.state)?.25+.25*pr:E1.state=='dormant'?0:pr*.35;G.tension=lerp(G.tension||0,th,Math.min(1,dt*1.5));S.tension(G.tension);
  hb-=dt;if(hb<0){const f=Math.max(G.tension,P.hp<60?.6:0);hb=f>.12?lerp(1.05,.46,f):.5;if(f>.12)S.heart(.15+f*.75)}
  pu.fear.value=lerp(pu.fear.value,clamp(G.tension*.9-.15+(P.hp<50?.25:0),0,1),Math.min(1,dt*3));pu.red.value=Math.max(P.hp<50?.28+.08*Math.sin(t*6):0,pu.red.value-dt*.9);G.shakeV=Math.max(0,G.shakeV-dt*1.5);
  S.lp=P;S.listener(cam.position.x,cam.position.y,cam.position.z,-Math.sin(P.yaw),-Math.cos(P.yaw));S.monster(E1.x,E1.z,E1.phase,E1.state=='off'?0:ch?.9:.45);
  evT-=dt;if(evT<0){evT=9+Math.random()*15;S.clank()}if(Math.random()<dt*.22)S.drip();
  hudT-=dt;if(hudT<0){hudT=.25;hud();$('stam').style.width=P.stam+'%';$('stam').parentNode.style.opacity=P.stam<99?1:0;const r=regionAt(P.x,P.z);if(r!=G.reg){G.reg=r;$('loc').textContent=NAMES[r]||'';$('loc').classList.remove('sh');void $('loc').offsetWidth;$('loc').classList.add('sh');
      if(r=='C'&&!G.slam&&G.placed+P.fuses>0){G.slam=1;const d=G.L.doors[2];if(d.open&&Math.hypot(P.x-d.x,P.z-d.z)>1){d.open=0;d.vel=9;S.door({x:d.x,z:d.z},true);G.shake(.3)}}}}
  for(const i of items)if(i.k=='fuse')i.obj.rotation.x=0;
  if(fv!=ft){fv=fv>ft?Math.max(ft,fv-fr*dt):Math.min(ft,fv+fr*dt)}pu.dark.value=1-fv}
const lerpA=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*Math.min(1,t);
function render(){R.info.reset();R.setRenderTarget(rt);R.render(scene,cam);R.setRenderTarget(null);R.render(pScene,pCam)}
G.step=step;G.render=render;G.interact=()=>{findTarget();interact()};G.power_=power;G.items=()=>items;G.die=die;G.R=R;G.cam=cam;
// ---- input
const nub=$('nub'),base=$('base');let lookId=null,lp=null;const RAD=58;
canvas.addEventListener('pointerdown',e=>{if(G.mode!='play')return;if(e.pointerType=='mouse'){if(!document.pointerLockElement)canvas.requestPointerLock?.();return}
  if(e.clientX<innerWidth*.42&&stick.id==null){stick.id=e.pointerId;stick.ox=e.clientX;stick.oy=e.clientY;base.style.left=e.clientX+'px';base.style.top=e.clientY+'px';base.classList.add('on')}else if(lookId==null){lookId=e.pointerId;lp=[e.clientX,e.clientY]}});
addEventListener('pointermove',e=>{if(e.pointerId===stick.id){let x=(e.clientX-stick.ox)/RAD,y=(e.clientY-stick.oy)/RAD;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l}const d=l<.12?0:1;stick.x=x*d;stick.y=y*d;nub.style.transform=`translate(${x*RAD}px,${y*RAD}px)`}else if(e.pointerId===lookId){const k=900/Math.max(600,innerWidth);lookD.x+=(e.clientX-lp[0])*k;lookD.y+=(e.clientY-lp[1])*k;lp=[e.clientX,e.clientY]}else if(document.pointerLockElement){lookD.x+=e.movementX*.5;lookD.y+=e.movementY*.5}});
const up=e=>{if(e.pointerId===stick.id){stick.id=null;stick.x=stick.y=0;nub.style.transform='';base.classList.remove('on')}if(e.pointerId===lookId)lookId=null};addEventListener('pointerup',up);addEventListener('pointercancel',up);
const tap=(id,f)=>$(id).addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();f(e)});
const light=()=>{if(P.bat<=0){say('No battery.');return}P.light=!P.light;S.click()};const crouch=()=>{P.crouch=!P.crouch;$('bc').classList.toggle('a',P.crouch);if(P.crouch){P.run=false;$('br').classList.remove('a')}};const run=()=>{P.run=!P.run;if(P.run&&P.crouch)crouch();$('br').classList.toggle('a',P.run)};
tap('act',()=>interact());tap('bl',light);tap('bc',crouch);tap('br',run);tap('bp',()=>pause());
addEventListener('keydown',e=>{if(e.repeat)return;keys[e.code]=1;if(G.mode=='play'){if(e.code=='KeyE')interact();if(e.code=='KeyF')light();if(e.code=='KeyC')crouch();if(e.code=='Escape')pause()}});addEventListener('keyup',e=>{keys[e.code]=0});
function pause(){if(G.mode!='play'||G.dead||G.win)return;G.mode='pause';G.playing=false;stick.id=null;stick.x=stick.y=0;lookId=null;base.classList.remove('on');show('pause');S.ok&&S.c.suspend()}
function resume(){S.ok&&S.c.resume();last=performance.now();G.mode='play';G.playing=true;show(null)}
window.onAppPause=()=>{if(G.mode=='play')pause();S.ok&&S.c.suspend()};window.onAppResume=()=>{if(G.mode!='pause'&&S.ok)S.c.resume()};
window.onBack=()=>{if(G.mode=='play'){pause();return 1}if(G.mode=='pause'||G.mode=='note'){if($('set').classList.contains('on')){back();return 1}resume();return 1}if($('set').classList.contains('on')||$('cred').classList.contains('on')){back();return 1}return G.mode=='menu'?0:1};
document.addEventListener('visibilitychange',()=>document.hidden?window.onAppPause():window.onAppResume());
const back=()=>show(G.mode=='pause'?'pause':'menu');
const on=(id,f)=>$(id).addEventListener('click',()=>{S.init();if(G.mode!='pause')S.ui();f()});
on('play',start);on('mset',()=>show('set'));on('mcred',()=>show('cred'));on('sb',()=>{S.ok&&G.mode=='pause'&&S.c.suspend();back()});on('cb',back);$('nc').addEventListener('click',()=>{S.paper();resume()});
$('pr').addEventListener('click',resume);on('ps',()=>show('set'));
const toMenu=()=>{S.ok&&S.c.resume();G.mode='menu';G.playing=false;G.dead=G.win=0;pu.red.value=pu.white.value=pu.fear.value=0;reset(true);menuScene();show('menu');last=performance.now()};$('pq').addEventListener('click',toMenu);$('dq').addEventListener('click',toMenu);$('wq').addEventListener('click',toMenu);
$('dr').addEventListener('click',()=>{reset(false);show(null);G.mode='play';G.playing=true;pu.fear.value=0;fade(1,0,1.5);last=performance.now();say('You wake up in Ward 1 again. It is still out there.',4)});
const sq=()=>{document.querySelectorAll('#q button').forEach((b,i)=>b.classList.toggle('a',i==cfg.q))};document.querySelectorAll('#q button').forEach((b,i)=>b.addEventListener('click',()=>{cfg.q=i;scale=1;saveCfg();sq();resize();render()}));sq();
$('sens').value=cfg.sens;$('sens').addEventListener('input',e=>{cfg.sens=+e.target.value;saveCfg()});$('vol').value=cfg.vol;$('vol').addEventListener('input',e=>{cfg.vol=S.vol=+e.target.value;if(S.ok)S.master.gain.value=S.vol;saveCfg()});pu.ex.value=1.35*cfg.br;$('brt').value=cfg.br;$('brt').addEventListener('input',e=>{cfg.br=+e.target.value;pu.ex.value=1.35*cfg.br;saveCfg();render()});$('inv').checked=!!cfg.inv;$('inv').addEventListener('change',e=>{cfg.inv=e.target.checked?1:0;saveCfg()});
addEventListener('contextmenu',e=>e.preventDefault());
load().catch(e=>{console.error(e);$('ltxt').textContent='Could not load: '+e.message});
