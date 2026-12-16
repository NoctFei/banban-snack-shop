'use strict';
// 码头画面使用独立的正交相机。只改变视觉缩放，不把显示尺寸、动画时间或手势状态送入物理引擎。
function harbor(canvas,atlas){
 const draw=canvas.getContext('2d',{alpha:false});
 const shore=document.createElement('canvas'),bg=shore.getContext('2d',{alpha:false});
 const crop=[[87,83,323,354],[87,83,323,354],[80,84,320,353],[49,17,351,366],[46,106,353,294],[109,94,291,306],[77,77,323,323],[66,129,327,276],[70,107,330,273],[40,148,360,252],[107,103,293,297],[19,180,382,220],[59,59,341,341],[131,20,269,387],[87,21,313,351],[0,54,320,348]];
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const title=document.getElementById('title'),stock=document.getElementById('stock'),meter=document.getElementById('meter');
 const previews=stock.querySelectorAll('canvas'),tau=Math.PI*2;
 let w=0,h=0,dpr=1,water=0,edge=0,space=0,time=0,spin=0,position=0;
 let effect='',age=10,particles=[],lastHeight=-1;
 const camera={cx:0,base:0,unit:1};
 // 读取图集中单件物品的透明边界，以物理模型的局部原点为旋转中心。
 function stamp(ctx,id,x,y,width,height=0,angle=0){
  const [l,t,r,b]=crop[id],cw=r-l,ch=b-t;
  if(!height)height=width*ch/cw;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  ctx.drawImage(atlas,id%4*400+l,Math.floor(id/4)*400+t,cw,ch,-width/2,-height/2,width,height);
  ctx.restore();
 }
 // 画椭圆、圆点或光斑，半径由相机或远景比例决定。
 function oval(ctx,x,y,a,b,color){
  ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,a,b,0,0,tau);ctx.fill();
 }
 // 画线段并保留圆头，车把、栈道和云边使用同一种笔触。
 function line(ctx,x,y,x2,y2,thick,color){
  ctx.beginPath();ctx.lineCap='round';ctx.strokeStyle=color;ctx.lineWidth=thick;ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();
 }
 // 为天空、雾层和海水建立只随窗口变化的纵向色带。
 function wash(top,bottom,stops){
  const fill=bg.createLinearGradient(0,top,0,bottom);
  for(const [a,color] of stops)fill.addColorStop(a,color);
  bg.fillStyle=fill;bg.fillRect(0,top,w,bottom-top);
 }
 // 由成组云朵组成的低饱和远景留出画面正中，避免干扰货物轮廓。
 function cloud(x,y,s){
  bg.save();bg.translate(x,y);bg.scale(s,s);
  for(const [a,b,r] of [[-42,-10,12],[-21,-16,17],[1,-24,24],[21,-11,13],[37,-8,9]])oval(bg,a,b,r,r,'#fff9e7');
  line(bg,-65,0,56,0,7,'#fff9e7');line(bg,-38,10,6,10,4,'#fff9e7');
  bg.restore();
 }
 // 丘陵和灯塔落在海平面上，给动态帆船留出航道。
 function cape(x,y,s,tower){
  bg.save();bg.translate(x,y);bg.scale(s,s);
  oval(bg,0,6,89,7,'#b8efe0');oval(bg,0,1,81,9,'#d9a264');oval(bg,0,-3,81,10,'#ffe3a2');
  oval(bg,0,-8,74,12,'#78b961');
  for(const [a,size] of [[-49,12],[-30,22],[47,16],[31,24],[59,11]]){
   oval(bg,a,-size-5,size*.72,size,'#397d65');oval(bg,a-2,-size-8,size*.56,size*.83,'#69ad67');
   oval(bg,a-4,-size*1.55,size*.4,size*.3,'#94c66d');
  }
  if(tower)stamp(bg,13,2,-63,41);
  else{
   oval(bg,0,-21,35,35,'#338376');oval(bg,-5,-24,31,31,'#62a66a');
  }
  line(bg,-34,15,12,15,3,'#c5efe2');line(bg,-15,23,29,23,2,'#c5efe2');
  bg.restore();
 }
 // 静态景物缓存为一层，设备分辨率会限制在双倍以内，降低移动端的逐帧开销。
 function scenery(){
  bg.setTransform(dpr,0,0,dpr,0,0);
  const S=Math.min(h/740,w/403),near=w*.5,span=Math.min(w*.46,h*.72);
  wash(0,water+2,[[0,'#69c6d5'],[.42,'#a1e2da'],[.83,'#ffebbc'],[1,'#ffce94']]);
  const sun=bg.createRadialGradient(w*.74,water*.67,0,w*.74,water*.67,h*.44);
  sun.addColorStop(0,'#fff2bdc9');sun.addColorStop(1,'#fff4d500');bg.fillStyle=sun;bg.fillRect(0,0,w,water);
  oval(bg,w*.74,water*.67,41*S,41*S,'#fff6c5');
  bg.globalAlpha=.71;
  cloud(near-span*.79,water*.5,S*1.15);cloud(near+span*.91,water*.72,S*.9);
  cloud(near+span*.49,water*.275,S*.49);cloud(near-span*.25,water*.34,S*.37);
  if(w>h*1.1){cloud(w*.1,water*.78,S*1.35);cloud(w*.86,water*.4,S*1.47)}
  bg.globalAlpha=1;
  for(let i=0;i<2;i++){
   const step=S*(i?98:154);
   for(let k=-1;k<w/step+2;k++){
    const x=k*step+Math.sin(7*k+5*i)*step*.32,high=(i?34:65)*(1+.39*Math.cos(4*k+.5))*S;
    oval(bg,x,water+high*.14,step*.88,high,i?'#73baac':'#a4c8b1');
   }
  }
  wash(water,h,[[0,'#9de2d0'],[.19,'#68ceca'],[.52,'#35aeb5'],[1,'#1d7585']]);
  for(let i=0;i<76;i++){
   const x=((i*.6180339)%1)*w,y=water+((i*.3877)%1)*(h-water);
   line(bg,x,y,x+(3+i%8*3)*S,y,1.1+i%3*.5,i%4?'#e4fff151':'#20859138');
  }
  cape(near-span*.89,water+24*S,S*.92,true);
  cape(near+span*.94,water+15*S,S*1.13,false);
  if(w>h*1.1){cape(0,water+73*S,S*1.45,false);cape(w*.99,water+42*S,S*1.62,true)}
 }
 // 保持货物的可触面积和相对间隔，堆高后自动调远镜头。
 function align(game){
  const u=Math.min(w/8.93,space/(game.height+2.6));
  camera.cx=w/2;camera.unit=u;camera.base=edge-1.32*u;
  const middle=camera.base-game.height*u*.49;
  title.style.top=middle+'px';lastHeight=game.height;
 }
 // 旋屏后以当前控件的实际安全边界重新布局，仅在尺寸变化时重绘远景。
 function resize(game){
  w=canvas.clientWidth;h=canvas.clientHeight;
  if(!w||!h)return;
  dpr=Math.min(2,devicePixelRatio||1,Math.sqrt(4000000/(w*h)));
  canvas.width=shore.width=Math.round(w*dpr);canvas.height=shore.height=Math.round(h*dpr);
  const short=w>h&&h<=510;
  edge=short?h*.917:stock.getBoundingClientRect().top-Math.min(25,h*.033);
  const top=short?Math.max(10,h*.08):Math.min(h*.225,meter.getBoundingClientRect().bottom+4);
  space=Math.max(108,edge-top);water=edge-.30*space;
  align(game);scenery();
 }
 // 预览区只在换货或得分时重绘，数字和实物名称一起读出。
 function preview(game){
  for(let i=0;i<2;i++){
   const box=previews[i],ctx=box.getContext('2d'),id=game.at(game.score+i+1),s=Ride.specs[id];
   ctx.clearRect(0,0,box.width,box.height);
   const u=Math.min(104/s.w,73/s.h);
   stamp(ctx,id,57,46,s.w*u,s.h*u);
   box.setAttribute('aria-label',s.name);
  }
 }
 // 码头栈道和车轮共用位移，轮子沿地面等速转动，颠簸时显示车底与木板的间隙。
 function pier(u){
  const y=edge,step=u*1.43;
  draw.fillStyle='#814533';draw.fillRect(0,y,w,h-y);
  draw.fillStyle='#d7864f';draw.fillRect(0,y,w,.5*u);
  draw.fillStyle='#ffc97d';draw.fillRect(0,y,w,.17*u);
  for(let x=position%step-step;x<w+step;x+=step){
   line(draw,x,y,x-7,y+.48*u,2.4,'#9e5836');
   line(draw,x+4,y+.05*u,x+step*.74,y+.05*u,2,'#ffe0a2');
   oval(draw,x+step*.75,y+.33*u,.041*u,.041*u,'#75432e');
   draw.fillStyle='#a6603c';draw.fillRect(x,y+.54*u,step*.96,h-y);
   line(draw,x+step*.21,y+.75*u,x+step*.61,y+.75*u,3,'#8d5035');
   line(draw,x+step*.42,y+.88*u,x+step*.83,y+.88*u,2,'#8d5035');
   line(draw,x+step*.15,y+1.51*u,x+step*.75,y+1.51*u,3,'#8d5035');
  }
  line(draw,0,y+.56*u,w,y+.56*u,4,'#6c3f32');
 }
 // 物件悬挂时显示抓钩和虚线落点。辅助线只标示中心，不预判反弹结果。
 function hook(game,x,y,u){
  const def=Ride.specs[game.at(game.score)],top=y-def.h*u/2,s=u*.42;
  draw.save();
  draw.setLineDash([4,7]);line(draw,x,y,x,camera.base,2.4,'#20686482');draw.restore();
  oval(draw,x,camera.base,u*.26,u*.05,'#713d247a');
  line(draw,x,0,x,top-s,Math.max(3,u*.088),'#27535c');
  line(draw,x-1,0,x-1,top-s,1.2,'#93b3a9');
  line(draw,x-s*.95,top-s*.3,x+s*.95,top-s*.3,s*.67,'#184a50');
  line(draw,x-s*.89,top-s*.48,x+s*.89,top-s*.48,s*.3,'#f8bd50');
  oval(draw,x,top-s*.64,s*.57,s*.57,'#2b6468');oval(draw,x,top-s*.64,s*.28,s*.28,'#ffb34b');
  stamp(draw,game.at(game.score),x,y,u*def.w,u*def.h);
 }
 // 落水和成功都从实际碰撞位置发出短粒子，减少动态效果时只保留物理运动。
 function react(name,game){
  effect=name;age=0;
  if(reduced.matches||!['safe','lost'].includes(name))return;
  const splash=name==='lost',pos=game.items[game.items.length-1].body.getPosition();
  const colors=splash?['#e2fff2','#a9f5f1','#68cfde']:['#ffda56','#fff3ac','#fff8e4','#ff9b40'];
  particles=[];
  for(let k=0;k<(splash?26:12);k++){
   const d=k*2.3999;
   particles.push({x:splash?game.splash:pos.x,y:splash?-.83:pos.y,vx:Math.sin(d)*(splash?3.3:2.1),vy:2.1+(k%6)*.64,color:colors[k%colors.length]});
  }
 }
 // 按真实姿态逐件绘制。在不同帧率下只推进外观用的时钟，不改变积分。
 function paint(game,aim,delta){
  if(!w||!h)return;
  if(game.height!==lastHeight)align(game);
  const {base,cx,unit:u}=camera,S=Math.min(h/740,w/403);
  const p=game.deck.getPosition(),x=cx+p.x*u,y=base-p.y*u;
  const drift=reduced.matches?0:delta;
  time+=drift;age+=delta;
  position-=drift*u*(game.phase==='move'?2.2:.59);
  spin+=drift*(game.phase==='move'?4.6:1.21);
  draw.setTransform(1,0,0,1,0,0);
  draw.drawImage(shore,0,0);
  draw.setTransform(dpr,0,0,dpr,0,0);
  const wing=Math.min(w*.42,h*.61);
  stamp(draw,14,cx-wing*.72+Math.sin(time*.33)*7,water*.41+Math.cos(time*.71)*6,S*48,0,Math.sin(time*.64)*.06);
  stamp(draw,15,cx+wing*.81+Math.sin(time*.39)*16,water+S*38+2*Math.sin(time*1.5),S*65,0,Math.sin(time*1.7)*.035);
  for(let j=0;j<3;j++){
   const xx=cx+wing*.61+(j%2*21+j*11)*S,yy=water*.476+Math.cos(1.4*time+j*2)*5-13*S*j;
   draw.beginPath();draw.moveTo(xx-8*S,yy);draw.quadraticCurveTo(xx-3*S,yy,xx,yy+4*S);draw.quadraticCurveTo(xx+3*S,yy-1,xx+9*S,yy-S);draw.strokeStyle='#3c7777';draw.lineWidth=1.75;draw.stroke();
  }
  pier(Math.min(w/8.93,space/10.25));
  oval(draw,x,edge,u*3.12,u*.13,'#74402d5a');
  for(const side of [-1,1]){
   stamp(draw,12,x+side*u*2.04,y+u*.82,u*1.01,u*1.01,spin);
  }
  line(draw,x-u*2.41,y+u*.56,x+u*2.41,y+u*.56,u*.16,'#203f41');
  stamp(draw,11,x,y+u*.247,Ride.span*u,.565*u);
  for(const {id,body} of game.items){
   const point=body.getPosition(),def=Ride.specs[id];
   stamp(draw,id,cx+point.x*u,base-point.y*u,u*def.w+.6,u*def.h+.6,-body.getAngle());
  }
  const panic=game.phase==='warn'||game.phase==='move'||game.phase==='over'||game.phase==='check';
  const face=panic?1:effect==='safe'&&age<.97?2:0;
  const step=Math.sin(time*6.7),hop=panic&&game.phase==='move'?.17:0;
  const left=cx-3.64*u,foot=edge-(.065*Math.abs(step)+hop)*u;
  oval(draw,left,edge,.69*u,.095*u,'#57372654');
  stamp(draw,face,left,foot-.9*u,1.55*u,1.8*u,panic?-.105:.045*step);
  if(game.phase==='aim')hook(game,cx+aim*u,base-game.height*u,u);
  if(age<.72&&particles.length){
   draw.globalAlpha=1-age/.72;
   for(const q of particles){
    const xx=cx+(q.x+q.vx*age)*u,yy=base-(q.y+q.vy*age-6*age*age)*u;
    oval(draw,xx,yy,.075*u,.099*u,q.color);
   }
   draw.globalAlpha=1;
  }
 }
 return {paint,resize,react,preview,camera};
}
