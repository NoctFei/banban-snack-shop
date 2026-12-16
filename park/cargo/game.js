'use strict';
// 仅接收整数车号和目标，不从地址恢复物理状态、本机纪录或任意可执行内容。
const dock=document.getElementById('dock'),bay=document.getElementById('bay');
const result=document.getElementById('result'),rest=document.getElementById('rest');
const swap=document.getElementById('swap'),loading=document.getElementById('loading');
const banner=document.getElementById('announce'),live=document.getElementById('live');
const target=document.getElementById('target'),addr=document.getElementById('address');
const query=new URLSearchParams(location.search);
const seedParam=query.get('s'),goalParam=query.get('goal');
const incoming=/^[1-9]\d{0,8}$/.test(seedParam||'')?Number(seedParam):0;
let goal=incoming&&/^(0|[1-9]\d{0,3})$/.test(goalParam||'')?Number(goalParam):null;
let best=Park.number(Park.read('cargo').best),previous=best,game,view;
let aim=0,motion=0,touchId=null,ready=false,last=0,pool=0,alertTime=0,ending=0;
const atlas=new Image();
// 随机车号不含用户信息。每局都可用链接复现最初的货序和相同的路况。
function newSeed(){
 return Math.floor(Math.random()*999999999)+1;
}
// 画面布局跟随可用高度，旋屏时不放下手中的货。
function resize(){
 if(!ready)return;
 resetInput();view.resize(game);view.paint(game,aim,0);
}
// 只在状态变化时刷新进度区和读屏说明，不触发每帧的文档布局。
function refresh(){
 const score=game.score,n=score+3-score%3;
 document.getElementById('score').textContent=score;
 document.getElementById('record').textContent='纪录 '+best;
 document.getElementById('checkpoint').textContent='第 '+n+' 件';
 document.getElementById('road').textContent=Ride.road(n);
 let i=0;
 for(const dot of document.querySelectorAll('#dots i')){
  dot.className=i<score%3?'ok':i===score%3?'ahead':'';i++;
 }
 swap.disabled=game.phase!=='aim'||game.swapped>=0;
 swap.querySelector('small').textContent=game.swapped>=0?'已用完':'剩 1 次';
 target.hidden=goal===null;
 dock.classList.toggle('duel',!target.hidden);
 if(!target.hidden)target.textContent=score>goal?'已超目标':'挑战 '+goal+' 件';
 const item=Ride.specs[game.at(score)].name;
 if(game.phase==='aim')live.textContent='已装 '+score+' 件，当前是'+item+'，下一件是'+Ride.specs[game.at(score+1)].name+'。第 '+n+' 件后有'+Ride.road(n);
 document.getElementById('ride-id').textContent='车号 '+game.seed+' · '+(Park.saved?'成绩只保存在这台设备':'本次成绩可能无法保存');
 view.preview(game);
}
// 短消息跟随对局时钟，暂停和后台不会吞掉路况预告。
function notify(label,duration,warn=false){
 banner.textContent=label;banner.hidden=!label;banner.classList.toggle('warn',warn);
 banner.classList.toggle('ready',game?.phase==='aim');alertTime=duration;
}
// 清除长按、拖动等进行中的输入，避免返回或关闭弹层时误投。
function resetInput(){
 motion=0;touchId=null;
}
// 重试使用相同车号，换车才清除原挑战目标。链接中只携带最初货序，不把换货选择强加给对手。
function begin(seed){
 resetInput();pool=0;last=0;ending=0;aim=0;notify('',0);
 best=Math.max(best,Park.number(Park.read('cargo').best));previous=best;
 game=Ride.start(seed);
 dock.classList.add('intro');
 document.getElementById('introline').textContent=goal===null?'左右拖动，松手装车':'拖动松手，试试超过 '+goal+' 件';
 refresh();resize();Park.pause(false);
 console.info('码头开工',{车号:seed,目标:goal});
}
// 允许在空中左右瞄准，触点远离屏幕中心时限制在吊钩实际行程。
function point(x){
 aim=Math.max(-Ride.limit,Math.min(Ride.limit,(x-view.camera.cx)/view.camera.unit));
}
// 浏览器可能在系统手势时取消指针。只有首个有效按下才进入瞄准。
function grab(e){
 if(!ready||game.phase!=='aim'||!e.isPrimary||e.button!==0||touchId!==null||rest.open||result.open)return;
 e.preventDefault();touchId=e.pointerId;bay.setPointerCapture(touchId);
 motion=0;dock.classList.remove('intro');notify('',0);point(e.clientX);
}
// 触控指针按住时实时移动，鼠标移出窗口后也能收到抬起事件。
function drag(e){if(e.pointerId===touchId)point(e.clientX)}
// 不被其他弹窗或后台打断时落货，每次有效抬起只有一次投放。
function release(e){
 if(e.pointerId!==touchId)return;
 resetInput();
 if(e.type==='pointerup'&&!rest.open&&!document.hidden){point(e.clientX);drop()}
}
// 关闭开场提示，记录玩家选择；碰撞期间锁住换货按钮。
function drop(){
 if(!game.drop(aim))return;
 motion=0;dock.classList.remove('intro');notify('',0);refresh();Park.sound('tap');
}
// 每局只有一次交换权，玩家能立即看见吊钩上的新物件。
function trade(){
 if(!ready||rest.open||result.open||touchId!==null||!game.swap())return;
 dock.classList.remove('intro');refresh();Park.sound('hold');notify('已换成'+Ride.specs[game.at(game.score)].name,.8);
}
// 暂停时抛弃未处理的时间，避免恢复后跳过关键的急刹动作。
function suspend(){
 if(!ready||rest.open||result.open||game.phase==='over')return;
 resetInput();Park.pause(true);rest.showModal();
}
// 暂停结束后从当前画面继续，根据音乐偏好恢复声音。
function resume(){
 if(rest.open)rest.close();
 last=0;pool=0;Park.pause(false);
 bay.focus({preventScroll:true});
}
// 切后台也按暂停处理，回到游戏后玩家可以先看清当前位置。
function visibility(){if(document.hidden)suspend()}
// 键盘装货兼容方向键和字母键。按钮本身的回车与空格交给浏览器无障碍行为。
function down(e){
 if(!ready||e.metaKey||e.altKey||e.ctrlKey||e.repeat)return;
 const key=e.key.toLowerCase();
 if(result.open){
  if(key==='r'){e.preventDefault();retry()}
  return;
 }
 if(rest.open)return;
 if(key==='escape'||key==='p'){e.preventDefault();suspend();return}
 if(game.phase!=='aim'||touchId!==null)return;
 if(key==='x'){e.preventDefault();trade();return}
 if(key===' '||key==='enter'){
  if(e.target.closest('button,a'))return;
  e.preventDefault();drop();return;
 }
 const side={arrowleft:-1,a:-1,arrowright:1,d:1}[key];
 if(side){
  e.preventDefault();motion=side;aim=Math.min(Ride.limit,Math.max(-Ride.limit,aim+side*.105));
  dock.classList.remove('intro');bay.focus({preventScroll:true});
 }
}
// 松开当前方向才停止移动，快速切换方向时不被上一个按键干扰。
function up(e){
 const side={arrowleft:-1,a:-1,arrowright:1,d:1}[e.key.toLowerCase()];
 if(motion===side)motion=0;
}
// 每件货落稳或通过路段后才触发记分。已通过的纪录在退出页面前同样有效。
function handle(event){
 view.react(event,game);
 if(event==='land')Park.sound('wood');
 else if(event==='warn'){
  notify('注意！'+Ride.road(game.score+1),2,true);Park.sound('bell');
 }else if(event==='go'){
  Park.sound('jump');notify(Ride.road(game.score+1)+'！',1.08,true);
 }else if(event==='safe'){
  if(game.score>best){
   best=Math.max(game.score,Park.number(Park.read('cargo').best));
   Park.save('cargo',{best});
  }
  aim=0;
  if(game.score%3===0){
   notify(game.score===6?'扛过急刹！码头章到手':'稳住了！'+game.score+' 件',1.12);
   Park.sound('win');
  }else{
   const n=game.score+1;
   if(n%3===0)notify('再装 1 件就'+Ride.road(n),1.12,true);
   else if(goal!==null&&game.score===goal+1)notify('超过挑战成绩了！',1);
   Park.sound('good');
  }
  refresh();
 }else if(event==='lost'){
  resetInput();ending=.79;Park.sound('off');
  notify(game.incident==='失稳'?'一直没能稳住':Ride.specs[game.lost].name+'掉了！',.6,true);
 }
}
// 结算用的件数来自本轮实际通过的路段，不以投放次数冒充成功件数。
function finish(){
 const n=game.score;
 document.getElementById('failure').textContent=game.incident==='失稳'?'货物一直没能稳住':(game.incident==='落货'?'':game.incident+'时，')+Ride.specs[game.lost].name+'掉了';
 document.getElementById('amount').textContent=n;
 document.getElementById('remark').textContent=n>=6?'扛过了第 6 件的急刹！':n===5?'就差这一次急刹了':n>=3?'减速带过了，再试试第 6 件':'先把底层铺稳，过第 3 件的减速带';
 document.getElementById('comparison').textContent=(goal!==null?(n>goal?'超过目标 '+(n-goal)+' 件':n===goal?'和挑战成绩打平':'离打平还差 '+(goal-n)+' 件'):(n>previous?'刷新本机纪录':'本机纪录 '+best+' 件'))+' · 车号 '+game.seed;
 document.getElementById('share-note').textContent='';
 addr.hidden=true;
 result.showModal();
 console.info('码头结算',{车号:game.seed,稳住:n,路况:game.incident,落水:Ride.specs[game.lost].name,已换货:game.swapped>=0});
}
// 选中网址作为剪贴板权限不可用时的手动后备，绝不调用消息发送接口。
function fallback(url){
 addr.hidden=false;addr.value=url;addr.focus();addr.select();addr.setSelectionRange(0,url.length);
 document.getElementById('share-note').textContent='长按或按 Ctrl+C 复制下方网址';
}
// 只复制本轮真实挑战地址。链接参数可以由访问者修改，所以只作本地挑战目标。
async function copy(){
 const original=game;
 const url='https://noctfei.github.io/banban-snack-shop/park/cargo/?s='+game.seed+'&goal='+game.score;
 try{
  await navigator.clipboard.writeText(url);
  if(original!==game||!result.open)return;
  addr.hidden=true;
  document.getElementById('share-note').textContent='已复制，朋友打开就是这车货';
  Park.sound('bell');
 }catch(error){
  if(original!==game||!result.open)return;
  console.info('改用手动复制',{原因:error.name});fallback(url);
 }
}
// 重开同一车，保留挑战分数且恢复一次换货机会。
function retry(){
 if(!result.open)return;
 result.close();begin(game.seed);bay.focus({preventScroll:true});
}
// 另开新局，刷新或复制地址时不再带着上一车的目标。
function fresh(){
 if(!result.open)return;
 result.close();goal=null;
 const seed=newSeed();
 if(location.protocol==='https:'||location.protocol==='http:')history.replaceState(null,'',location.pathname+'?s='+seed);
 begin(seed);bay.focus({preventScroll:true});
}
// 每个物理步都按固定顺序结算。卡顿时限制追帧量，玩家不会在一次后台切换后错过整轮运动。
function frame(now){
 requestAnimationFrame(frame);
 const elapsed=last?Math.min(.075,(now-last)/1000):0;
 last=now;
 if(!ready||document.hidden||rest.open||result.open)return;
 if(motion&&game.phase==='aim')aim=Math.max(-Ride.limit,Math.min(Ride.limit,aim+elapsed*4.4*motion));
 if(alertTime>0&&(alertTime-=elapsed)<=0)banner.hidden=true;
 if(game.phase==='over'){
  ending-=elapsed;
  if(ending<=0&&!result.open)finish();
 }else if(game.phase!=='aim'){
  // 仅在单次落货或过弯后已等待两秒时加快余下帧的播放，逐步碰撞与路况顺序保持一致。
  const settling=game.phase==='fall'||game.phase==='check';
  pool+=elapsed*(settling&&game.age>240?2.4:1);
  while(pool>=Ride.dt){
   pool-=Ride.dt;
   const event=game.step();
   if(event)handle(event);
   if(game.phase==='aim'||game.phase==='over'||event==='warn'){pool=0;break}
  }
 }
 view.paint(game,aim,elapsed);
}
// 仅当图集与脚本全部就绪后启用操作，避免第一次触摸时页面只有空背景。
function boot(){
 try{
  view=harbor(bay,atlas);ready=true;begin(incoming||newSeed());
  loading.hidden=true;requestAnimationFrame(frame);
 }catch(error){problem(error)}
}
// 加载失败保留重新请求入口，设备禁用绘图时仍能回到游乐场。
function problem(error){
 ready=false;
 console.warn('码头初始化失败',{原因:error.name||'图集不可用'});
 loading.innerHTML='<div>码头备货失败<br><br><button class="p-link" id="try">再试一次</button> <a class="p-link" href="../index.html">回游乐场</a></div>';
 document.getElementById('try').addEventListener('click',reload);
}
// 从原地址重载，保留朋友发来的目标。
function reload(){location.reload()}
// 结算时按退出键等同于快捷重试，防止关闭弹窗后留在不可操作的终止状态。
function escape(e){e.preventDefault();retry()}
window.addEventListener('resize',resize);
window.addEventListener('blur',suspend);
document.addEventListener('visibilitychange',visibility);
bay.addEventListener('pointerdown',grab);bay.addEventListener('pointermove',drag);
for(const name of ['pointerup','pointercancel','lostpointercapture'])bay.addEventListener(name,release);
window.addEventListener('keydown',down);window.addEventListener('keyup',up);
swap.addEventListener('click',trade);
document.getElementById('pause').addEventListener('click',suspend);
document.getElementById('resume').addEventListener('click',resume);
rest.querySelector('.p-button').addEventListener('click',resume);
rest.addEventListener('close',resume);
document.getElementById('retry').addEventListener('click',retry);
document.getElementById('fresh').addEventListener('click',fresh);
document.getElementById('share').addEventListener('click',copy);
result.addEventListener('cancel',escape);
atlas.addEventListener('load',boot);atlas.addEventListener('error',problem);
atlas.src='../art/goods.webp';
