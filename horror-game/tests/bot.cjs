// plays the whole game headlessly: walks to each fuse through doors, restores power, leaves
require('./t.cjs')(async(p)=>{const t0=Date.now(),mode=process.argv[3];
 await p.evaluate(()=>{document.getElementById('play').click();__g.R.shadowMap.enabled=false});
 const res=await p.evaluate(([mode])=>{const g=__g,P=g.P,L=g.L,log=[],st={};let path=null,pi=0,stuck=0,lp=[P.x,P.z],time=0,deaths=0,bad=0,pen=0,gl=null,re=0;const key=(c,d)=>dispatchEvent(new KeyboardEvent(d?'keydown':'keyup',{code:c}));
  const goal=()=>{if(g.power)return[18,23.2];let b,bd=1e9;for(const i of g.items())if(i.k=='fuse'){const q=L.path(P.x,P.z,i.x,i.z);if(!q){log.push('UNREACHABLE '+i.x+','+i.z);continue}if(q.len<bd){bd=q.len;b=i}}return b?[b.x,b.z,b]:[31.5,1.1]};
  if(mode=='god')g.hurt=()=>{st.hits=(st.hits||0)+1};
  const end=o=>({...o,time:time|0,deaths,stuck,bad,pen,st,log,fuses:g.placed+P.fuses});
  for(let f=0;f<30*60*9;f++){const dt=1/30;time+=dt;if(g.win)return end({win:true});
   if(g.mode=='dead'){deaths++;log.push('death '+(time|0)+' '+(g.killer===g.E1?'E1':'E2'));document.getElementById('dr').click();gl=null;if(deaths>5)return end({lost:true})}
   if(!g.dead){if(re--<0||!gl){gl=goal();path=L.path(P.x,P.z,gl[0],gl[1]);pi=1;re=20}
    if(path){let n=path[pi];while(n&&Math.hypot(n[0]-P.x,n[1]-P.z)<.3)n=path[++pi];const near=Math.hypot(gl[0]-P.x,gl[1]-P.z),t=n||gl;P.yaw=Math.atan2(-(t[0]-P.x),-(t[1]-P.z));P.run=mode!='walk'&&(g.E1.state=='chase'||g.power);key('KeyW',!!n);
     const d=L.doors.find(d=>!d.exit&&!d.open&&Math.hypot(d.x-P.x,d.z-P.z)<1.2);
     if(d&&f%8==0){P.yaw=Math.atan2(-(d.x-P.x),-(d.z-P.z));g.interact()}
     else if(!d&&near<1.6&&(!n||near<1.1)&&f%4==0){P.yaw=Math.atan2(-(gl[0]-P.x),-(gl[1]-P.z));const c=!gl[2]&&!g.power;g.interact();if(g.mode=='note')document.getElementById('nc').click();if(c&&P.fuses==0){g.placed=5;g.power_()}re=0}}}
   g.step(dt);
   for(const e of[g.E1,g.E2]){const k=(e.main?'A_':'B_')+e.state;st[k]=(st[k]||0)+1;if(!isFinite(e.x+e.z+e.yaw))bad++;if(!['off','dormant','kill'].includes(e.state)&&!L.free(e.x,e.z))pen++}
   if(f%90==0){if(Math.hypot(P.x-lp[0],P.z-lp[1])<.15&&!g.dead){stuck++;if(stuck<6)log.push('stuck '+[P.x.toFixed(1),P.z.toFixed(1),gl&&gl.slice(0,2).map(v=>v.toFixed(1))])}lp=[P.x,P.z]}}
  return end({timeout:true,pos:[P.x,P.z],goal:gl&&gl.slice(0,2)})},[mode]);
 console.log(mode,((Date.now()-t0)/1000).toFixed(1)+'s',JSON.stringify(res))},8300+(+process.argv[2]))
