'use strict';
// 物理计算使用米与秒，绘制和设备像素比不参与判定。命令行复测使用同一份物理模块。
const Ride=(()=>{
 const P=typeof planck==='undefined'?require('./vendor/planck.min.js'):planck;
 const V=P.Vec2,dt=1/120,span=5.94,limit=3.64;
 const specs={
  4:{name:'快递箱',w:2.14,h:1.30,weight:1.02,grip:.69},
  5:{name:'蓝箱子',w:1.33,h:1.55,weight:.94,grip:.63},
  6:{name:'西瓜',w:1.42,h:1.42,weight:1.19,grip:.57},
  7:{name:'奶酪',w:2.01,h:1.12,weight:.94,grip:.75},
  8:{name:'软面包',w:1.77,h:1.12,weight:.70,grip:.81},
  9:{name:'曲奇盒',w:2.32,h:.75,weight:.94,grip:.56},
  10:{name:'红茶罐',w:1.46,h:1.52,weight:1.02,grip:.61}
 };
 // 首批货先给平底支撑，再让玩家接住会滚的西瓜。后续每七件都不重样，切换路况不消耗随机数。
 function manifest(seed){
  let state=seed>>>0;
  // 使用固定的整数运算，同一车号在各种浏览器中给出同一个序列。
  function choose(n){
   state=(Math.imul(state,1664525)+1013904223)>>>0;
   return Math.floor(state/4294967296*n);
  }
  const flat=choose(2)?4:9,upright=choose(2)?5:10;
  const list=[flat,upright,8,6,flat===4?9:4,upright===5?10:5,7];
  if(choose(2))[list[1],list[2]]=[list[2],list[1]];
  // 每次仅生成下一批即将需要的货，长局也不设人为最高分。
  function parcel(i){
   while(list.length<=i){
    const batch=[4,5,6,7,8,9,10];
    while(batch.length)list.push(batch.splice(choose(batch.length),1)[0]);
   }
   return list[i];
  }
  return parcel;
 }
 // 以相同的形状计算碰撞和辅助线，奶酪按三角形的实际重心施力，面包切去上角。
 function solid(id){
  const x=specs[id].w/2,y=specs[id].h/2;
  if(id===6)return P.Circle(x);
  if(id===7)return P.Polygon([V(-x,-y),V(x,-y),V(-x,y)]);
  if(id===8)return P.Polygon([V(-x,-y),V(x,-y),V(x,y*.33),V(.83*x,y*.78),V(.52*x,y),V(-.52*x,y),V(-.83*x,y*.78),V(-x,y*.33)]);
  return P.Box(x,y);
 }
 // 路段有明确的预告与方向。后段增加推车加速度，但不改变相同车号的碰撞条件。
 function road(number){
  const zone=(Math.ceil(number/3)-1)%3;
  return ['减速带','急刹车','急转弯'][zone];
 }
 // 使用平滑位移曲线驱动车台，前进和回正都通过速度及接触摩擦传力。终点精确回到原处。
 function path(score,t){
  const strength=1+Math.min(.55,Math.floor(score/9)*.09);
  const u=Math.min(1,t),pi=Math.PI;
  if(score%9===0)return [Math.sin(2*pi*u)*Math.sin(pi*u)*.49*strength,0];
  if(score%9===6){
   const z=u<.33?u/.33:(1-u)/.67;
   return [-.64*strength*z*z*(3-2*z),0];
  }
  return [.14*Math.sin(2*pi*u)*Math.sin(pi*u),.37*strength*Math.sin(pi*u)**4];
 }
 // 新车只持有本局状态。等待玩家瞄准时冻结已稳定的动力学，让思考时间不影响同车公平性。
 function start(seed){
  const world=new P.World(V(0,-23)),parcel=manifest(seed);
  const deck=world.createKinematicBody(V(0,0));
  deck.createFixture(P.Box(span/2,.19,V(0,-.19),0),{friction:.79,restitution:0});
  const run={deck,seed,items:[],score:0,phase:'aim',age:0,steady:0,top:0,height:7.65,swapped:-1,landed:false};
  // 全车只有一次换序权，后面的货序不受影响。
  function at(i){
   if(run.swapped>=0&&i===run.swapped)return parcel(i+1);
   if(run.swapped>=0&&i===run.swapped+1)return parcel(i-1);
   return parcel(i);
  }
  // 开始新阶段时清空持续时间，防止上一阶段的稳定帧被当成过关条件。
  function enter(next){run.phase=next;run.age=0;run.steady=0}
  // 直接读刚体的旋转后最高点，使下一个物件的初始位置与视窗大小无关。
  function ceiling(){
   let result=0;
   const bounds=new P.AABB();
   for(const {body} of run.items){
    const shape=body.getFixtureList().getShape();
    shape.computeAABB(bounds,body.getTransform(),0);
    result=Math.max(result,bounds.upperBound.y);
   }
   return result;
  }
  // 仅接受处于瞄准阶段的有效坐标，触摸、鼠标和键盘全部按百分之一米对齐。
  function drop(x){
   if(run.phase!=='aim'||!Number.isFinite(x))return false;
   const id=at(run.score),def=specs[id];
   const pos=Math.max(-limit,Math.min(limit,Math.round(x*100)/100));
   const body=world.createDynamicBody({position:V(pos,run.height),linearDamping:.13,angularDamping:id===6?.84:.33,bullet:true});
   body.createFixture(solid(id),{density:def.weight,friction:def.grip,restitution:id===6?.12:.038});
   run.items.push({id,body});run.landed=false;
   enter('fall');
   return true;
  }
  // 同局不可反复兑换，重试才恢复一次交换机会。
  function swap(){
   if(run.phase!=='aim'||run.swapped>=0)return false;
   run.swapped=run.score;return true;
  }
  // 落水前已经通过的路段才算成绩。下一件的高度随货堆上升，预留吊钩和下落空间。
  function safe(){
   run.score++;
   run.top=ceiling();run.height=Math.max(7.65,run.top+3.22);
   enter('aim');
   return 'safe';
  }
  // 每次只结算一帧。预告停顿后才发车，途中掉件不会计入刚放下的那一件。
  function step(){
   if(run.phase==='aim'||run.phase==='over')return;
   run.age++;
   if(run.phase==='warn'){
    if(run.age<79)return;
    enter('move');return 'go';
   }
   if(run.phase==='move'){
    const [x,y]=path(run.score+1,run.age/120),pos=deck.getPosition();
    deck.setLinearVelocity(V((x-pos.x)/dt,(y-pos.y)/dt));
   }
   world.step(dt,10,5);
   let peak=0;
   for(const {id,body} of run.items){
    const pos=body.getPosition(),v=body.getLinearVelocity();
    if(pos.y< -1.12||Math.abs(pos.x)>6.3||!Number.isFinite(pos.x+pos.y)){
     run.lost=id;run.splash=Number.isFinite(pos.x)?pos.x:0;
     run.incident=run.phase==='move'||run.phase==='check'?road(run.score+1):'落货';
     enter('over');return 'lost';
    }
    peak=Math.max(peak,Math.abs(v.x),Math.abs(v.y),Math.abs(body.getAngularVelocity())*.58);
   }
   if(run.phase==='move'){
    if(run.age===120){
     deck.setLinearVelocity(V(0,0));enter('check');
    }
    return;
   }
   if(!run.landed){
    const last=run.items[run.items.length-1].body;
    for(let edge=last.getContactList();edge;edge=edge.next){
     if(edge.contact.isTouching()){run.landed=true;return 'land'}
    }
   }
   // 圆件的轻微余振会延长等待时间，连续静稳后再放行。超长颤动只放宽静稳阈值，不给落水物计分。
   run.steady=peak<(run.age>450?.22:.105)?run.steady+1:0;
   // 罕见的持续振动按未稳住结束，避免物理异常时锁死操作。
   if(run.age>=1920){
    run.lost=run.items[run.items.length-1].id;run.splash=0;run.incident='失稳';
    enter('over');return 'lost';
   }
   if(run.steady<29)return;
   if(run.phase==='fall'&&(run.score+1)%3===0){enter('warn');return 'warn'}
   return safe();
  }
  return Object.assign(run,{at,drop,step,swap});
 }
 return {start,dt,road,specs,span,limit};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Ride;
