// plays one job from the menu to the payslip: bot.cjs <job> <mode god|run|walk> <seed>
require('./t.cjs')(async(p,shot)=>{const[j,mode,seed]=[+process.argv[2],process.argv[3],+process.argv[4]||1];
 const r=await p.evaluate(async([j,mode,seed])=>{let s=seed*7919;Math.random=()=>{s=(s*16807)%2147483647;return s/2147483647};const g=__g,log=[],dt=1/30;document.getElementById('j'+j).click();
  if(mode=='god')g.hurt=()=>{};let bad=0,T0=g.time,stuck=0,states={},spoke=new Set(),lp=[0,0],still=0;const P=g.P,E=g.E1;const K=window,key=(c,d)=>dispatchEvent(new KeyboardEvent(d?'keydown':'keyup',{code:c}));
  const tick=()=>{g.step(dt);const c=g.cur();if(c?.k)spoke.add(c.k);states[E.state]=(states[E.state]||0)+dt;if(![P.x,P.z,E.x,E.z,P.yaw].every(Number.isFinite))bad++;if(!g.dead&&!P.hidden&&!g.L.free(P.x,P.z))bad+=0};
  for(let i=0;i<30*40&&g.intro;i++)tick();
  let deaths=0,w=false,last='',path=null,pt=0,n=0;const go=(x,z,stop)=>{pt-=dt;if(!path||pt<=0){path=g.L.path(P.x,P.z,x,z);pt=.5}if(!path||!path.length){stuck+=dt;return false}let q=null;for(let i=Math.min(path.length-1,3);i>=0;i--){const a=path[i],b=Array.isArray(a)?a:[a.x,a.z];if(Math.hypot(b[0]-P.x,b[1]-P.z)>.35){q=b}}const a=path[1]||path[0],b0=Array.isArray(a)?a:[a.x,a.z];q=q||b0;
    const yaw=Math.atan2(-(q[0]-P.x),-(q[1]-P.z));P.yaw+=Math.atan2(Math.sin(yaw-P.yaw),Math.cos(yaw-P.yaw))*.35;if(!w){key('KeyW',1);w=true}return true};
  const halt=()=>{if(w){key('KeyW',0);w=false}};
  for(;n<30*700;n++){if(g.mode=='win')break;if(g.mode=='dead'){deaths++;halt();if(deaths>12)break;document.getElementById('dr').click();path=null;continue}
   if(g.dead||g.end){halt();tick();continue}
   const L=g.L,J=L.J,lf=g.left(),d=Math.hypot(E.x-P.x,E.z-P.z);
   if(mode=='run')key('ShiftLeft',E.state=='chase'||E.state=='hunt');
   if(mode!='god'&&E.state=='chase'&&d<4&&d>1.4&&g.K.ban&&n%20==0)g.drop();
   let tx,tz;const t=lf.length?J.items[lf.slice().sort((a,b)=>{const A=J.items[a],B=J.items[b];return Math.hypot(A[0]-P.x,A[A.length-1]-P.z)-Math.hypot(B[0]-P.x,B[B.length-1]-P.z)})[0]]:null;if(t){tx=t[0];tz=t[2]}else{tx=J.goal[0];tz=J.goal[1]}
   // boombox if the monster is near one
   const rd=L.radios.find(m=>!m.on&&m.cool<=0&&Math.hypot(m.x-P.x,m.z-P.z)<3.5&&['chase','hunt'].includes(E.state)&&d<9);if(rd&&mode!='god'){tx=rd.x;tz=rd.z}
   const dist=Math.hypot(tx-P.x,tz-P.z);const k=g.target();
   const want=rd&&mode!='god'?'radio':lf.length?'item':'goal';
   if(k&&(k.t==want&&(want!='item'||k.i.goal)||(k.t=='item'&&!k.i.goal&&g.K.ban<3))){g.interact();path=null}
   else if(k&&k.t=='door'&&!k.d.open&&k.d.id!='exit'&&n%6==0){g.interact()}
   if(dist<2){P.yaw+=Math.atan2(Math.sin(Math.atan2(-(tx-P.x),-(tz-P.z))-P.yaw),Math.cos(Math.atan2(-(tx-P.x),-(tz-P.z))-P.yaw))*.5;if(dist>1.1)go(tx,tz);else halt()}else go(tx,tz);
   if(still>1&&n%40<14){P.yaw+=(n/40|0)%2?1.9:-1.9}
   tick();if(n%30==0){if(Math.hypot(P.x-lp[0],P.z-lp[1])<.1)still++;else still=0;lp=[P.x,P.z];if(still>40)break}
  }
  return{j,mode,seed,end:g.mode,min:+(n*dt/60).toFixed(1),deaths,bad,stuck:+stuck.toFixed(1),still,st:g.st,left:g.left(),at:[P.x.toFixed(1),P.z.toFixed(1)],states:Object.fromEntries(Object.entries(states).map(([k,v])=>[k,Math.round(v)])),spoke:[...spoke].join(' '),pay:document.getElementById('slip').innerText.replace(/\n/g,' ')}},[j,mode,seed]);console.log(JSON.stringify(r))},8700+ +process.argv[2]*10+({god:0,run:1,walk:2})[process.argv[3]]+(+process.argv[4]||1)*30)
