require('./t.cjs')(async(p)=>{const t0=Date.now(),mode=process.argv[3],end=process.argv[4];
 await p.evaluate(()=>{__noamb=1;localStorage.clear();document.getElementById('play').click();__g.R.shadowMap.enabled=false});
 const res=await p.evaluate(([mode,ending])=>{const g=__g,P=g.P,L=g.L,log=[],st={},said=[];let path=null,pi=0,stuck=0,lp=[P.x,P.z],time=0,deaths=0,bad=0,pen=0,gl=null,re=0,qs=null,lastSay='',seed=+mode.slice(-1)||1;const key=(c,d)=>dispatchEvent(new KeyboardEvent(d?'keydown':'keyup',{code:c}));
  const near=(a,f=()=>1)=>{let b,bd=1e9;for(const o of a){if(!f(o))continue;const q=L.path(P.x,P.z,o.fx??o.x,o.fz??o.z);if(!q)continue;if(q.len<bd){bd=q.len;b=o}}return b};
  const toy=()=>{const t=near(L.toys,t=>t.cool<=0);return t?[t.x,t.z,'toy']:null};const key_=id=>{const i=g.items().find(i=>i.id==id);return i&&[i.x,i.z,'item']};
  const goal=()=>{const K=g.K;if(g.end=='good')return g.exitOpen?[6.75,.2,'door']:null;if(g.end)return null;if(g.heart)return g.heart==2?(ending=='bad'?(K.n?[L.gmb.x,L.gmb.z,'gmb']:toy()):[g.E1.x,g.E1.z,'heart']):null;
   if(!K.winder){const i=g.items().find(i=>i.k=='winder');return[i.x,i.z,'item']}
   const tp=g.items().find(i=>i.k=='tape'&&L.path(P.x,P.z,i.x,i.z));if(tp&&K.gate&&(mode.startsWith('tape')||!g.cur()))return[tp.x,tp.z,'item'];
   if(!K.gate)return K.n?[L.sockGate.x,24.6,'gate',24]:toy();if(!K.moon)return K.belt>1?key_('moon'):K.n?[L.sockBelt.x,16.9,'belt',16.4]:toy();
   if(!K.star)return K.lid?key_('star'):(()=>{const v=L.vats[[2,1,3,0][g.order.length]];return[v.x,v.z+.3,'vat',v.z]})();
   if(!K.cloud)return K.chest?key_('cloud'):K.n?[L.chest.x,L.chest.z,'chest']:toy();if(!K.door)return[6.75,9,'door'];return K.n?[L.gmb.x,L.gmb.z,'gmb']:toy()};
  if(/god|tape/.test(mode))g.hurt=()=>{st.hits=(st.hits||0)+1};
  const fin=o=>({...o,time:time|0,deaths,stuck,bad,pen,tapes:g.K.tapes.length,st,log,said:said.join(' ')});
  for(let f=0;f<30*60*16;f++){const dt=1/30;time+=dt;const c=g.cur();if(c?.k&&c.k!=lastSay){lastSay=c.k;said.push(c.k)}
   if(g.mode=='win')return fin({end:document.getElementById('wt').textContent,tp:document.getElementById('wn').textContent});
   const q=JSON.stringify([g.K.winder,g.K.gate,g.K.belt,g.K.moon,g.K.lid,g.K.star,g.K.chest,g.K.cloud,g.K.door,g.zw,g.heart,g.end]);if(q!=qs){qs=q;log.push((time|0)+'s'+q.replace(/[",\[\]]/g,''))}
   if(g.mode=='dead'){deaths++;log.push('death '+(time|0));document.getElementById('dr').click();gl=null;if(deaths>12)return fin({lost:true})}
   if(!g.dead&&g.playing){if(re--<0||!gl){gl=goal();path=gl&&L.path(P.x,P.z,gl[0],gl[1]);pi=1;re=15;if(gl&&!path)log.push('NOPATH '+gl)}
    let mv=false;
    // flee to a music box when chased and a turn is spare
    const E=g.E1,ch=E.state=='chase';if(ch&&!mode.startsWith('god')&&g.K.n){const m=near(L.mboxes,m=>!m.on);if(m){gl=[m.x,m.z,'mbox'];path=L.path(P.x,P.z,m.fx,m.fz);pi=1;re=8}}
    if(gl&&path){let n=path[pi];while(n&&Math.hypot(n[0]-P.x,n[1]-P.z)<.3)n=path[++pi];const nr=Math.hypot(gl[0]-P.x,gl[1]-P.z),t=n||gl;P.yaw=Math.atan2(-(t[0]-P.x),-(t[1]-P.z));P.run=!mode.startsWith('walk')&&ch;mv=!!n;
     const d=L.doors.find(d=>!d.lock&&!d.open&&Math.hypot(d.x-P.x,d.z-P.z)<1.2);
     if(d&&!(g.end=='good'))  {if(f%8==0){P.yaw=Math.atan2(-(d.x-P.x),-(d.z-P.z));g.interact()}}
     else if(nr<1.95&&f%4==0){const y=P.yaw;P.yaw=Math.atan2(-(gl[0]-P.x),-((gl[3]??gl[1])-P.z));const T=g.target();if(T&&T.t==gl[2]&&(T.t!='vat'||T.i==[2,1,3,0][g.order.length])){g.interact();re=0;gl=null}else P.yaw=y}}
    key('KeyW',mv)}
   g.step(dt);const e=g.E1;st[e.state]=(st[e.state]||0)+1;if(!isFinite(e.x+e.z+e.yaw+P.x+P.z))bad++;if(!['gone','kill','statue','plead'].includes(e.state)&&!L.free(e.x,e.z))pen++;
   if(f%90==0){if(gl&&!g.intro&&Math.hypot(P.x-lp[0],P.z-lp[1])<.15&&!g.dead){stuck++;if(stuck<8)log.push('stuck '+[P.x.toFixed(1),P.z.toFixed(1),g.E1.state,...gl,P.hidden?'hid':''])}lp=[P.x,P.z]}}
  return fin({timeout:true,pos:[P.x,P.z],goal:gl})},[mode,end]);
 console.log(mode,end,((Date.now()-t0)/1000).toFixed(1)+'s',JSON.stringify(res))},8300+(+process.argv[2]))
