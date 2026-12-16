'use strict';
// 三个新页面共用本机游园记录。经典版存档只读，继续沿用它自己的保存和音量设置。
const Park=(()=>{
 const temp=new Map();
 const keys={book:'banban.park.v1',night:'banban.night.v1',cargo:'banban.cargo.v1',audio:'banban.island.audio',classic:'banban.shop.v2'};
 let canSave=true,context,fx,track,task,mix,source,offset=0,start=0,active=false,paused=false;
 const icons={
  map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15"/>',
  book:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 17h16M7 3v14m6-11 1.2 2.4 2.8.4-2 2 .5 2.7-2.5-1.2-2.5 1.2.5-2.7-2-2 2.8-.4z"/>',
  sound:'<path d="M4 9h4l5-4v14l-5-4H4zM17 8q4 4 0 8m3-11q7 7 0 14"/>',
  muted:'<path d="M4 9h4l5-4v14l-5-4H4zM17 9l5 6m0-6-5 6"/>',
  music:'<path d="M9 17V6l11-3v12M9 10l11-3"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/>',
  pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  next:'<path d="m9 5 7 7-7 7"/>',
  tick:'<path d="m4 12 5 5L20 6"/>',
  replay:'<path d="M4 10a8 8 0 1 1 2.6 8M4 4v6h6"/>',
  link:'<path d="m9 15 6-6m-6 2-3 3a4 4 0 1 0 5 6l4-4m0-3 3-3a4 4 0 1 0-5-6l-4 4"/>'
 };
 // 图标名来自内置控件，不读取用户可控的图形标记。
 function icon(name){
  return '<svg class="park-icon" aria-hidden="true" viewBox="0 0 24 24">'+icons[name]+'</svg>';
 }
 // 浏览器关闭存储时允许继续当前局，整页跳转后无法保证进度保留。
 function read(id){
  const k=keys[id];
  if(!k)return {};
  try{
   const raw=JSON.parse(canSave?localStorage.getItem(k):null);
   if(raw&&typeof raw==='object'&&!Array.isArray(raw))return raw;
  }catch(error){
   if(error.name!=='SyntaxError')canSave=false;
   console.warn('本机记录暂不可用',{项目:id,原因:error.name});
  }
  return temp.get(id)||{};
 }
 // 仅保存游乐场自己的三个项目数据与偏好，避免旧存档被跨页覆盖。
 function save(id,obj){
  if(!keys[id]||id==='classic')return;
  temp.set(keys[id],obj);
  if(!canSave)return;
  try{localStorage.setItem(keys[id],JSON.stringify(obj))}
  catch(error){canSave=false;console.warn('本次改用临时进度',{项目:id,原因:error.name})}
 }
 // 分数与解锁数量都要能由本机实际玩法产生，拒绝越界值。
 function number(n,max=1e6){return Number.isSafeInteger(n)&&n>=0&&n<=max?n:0}
 const prior=read('audio'),classic=read('classic');
 const pref={music:typeof prior.music==='boolean'?prior.music:false,fx:typeof prior.fx==='boolean'?prior.fx:classic.sound!==false};
 // 首次触摸或点击以后再申请音频设备，低配设备可禁用声音继续游戏。
 function engine(){
  if(!context){
   const Audio=window.AudioContext||window.webkitAudioContext;
   if(!Audio)throw new Error('浏览器没有音频接口');
   context=new Audio();
   fx=context.createGain();fx.gain.value=.54;fx.connect(context.destination);
  }
  if(context.state==='suspended')context.resume().catch(blocked);
  return context;
 }
 // 设备暂时拒绝声音时，下一次玩家操作会重新激活。
 function blocked(){active=false;console.info('等待下次点击恢复声音',{事件:'音频被挂起'})}
 // 只在开关开启、对局未暂停且页面可见时出声。
 function allowed(){return active&&!paused&&!document.hidden}
 // 先淡出当前声部再停止，保留乐曲位置，快速切换不会生成双重配乐。
 function silence(){
  if(!source||!context)return;
  const t=context.currentTime;
  offset=(offset+Math.max(0,t-start))%track.duration;
  mix.gain.cancelScheduledValues(t);mix.gain.setTargetAtTime(0,t,.027);
  source.stop(t+.16);source=null;mix=null;
 }
 // 延后合成原版主题曲。等待期间玩家可能改变偏好或离开页面，所以完成后再次校验开关。
 async function syncMusic(){
  if(!allowed()||!pref.music){silence();return}
  try{
   const audio=engine();
   if(source)return;
   if(!track){
    if(!task)task=renderSong();
    track=await task;
   }
   if(!allowed()||!pref.music||source)return;
   source=audio.createBufferSource();source.buffer=track;source.loop=true;
   mix=audio.createGain();mix.gain.value=0;source.connect(mix);mix.connect(audio.destination);
   start=audio.currentTime;mix.gain.setTargetAtTime(.44,start,.125);source.start(start,offset);
  }catch(error){
   source=null;task=null;pref.music=false;save('audio',pref);update();
   console.warn('配乐暂不可用',{原因:error.name});
  }
 }
 // 音效随动作而变，只在落稳、翻车等离散事件发声，不按帧创建节点。
 function sound(kind='tap'){
  if(!pref.fx||!allowed())return;
  try{
   const audio=engine();
   const notes={tap:[554,659],wood:[172,240],good:[523,659,784],win:[523,659,784,1046],off:[330,233,147],hold:[392,493],bell:[784,880],jump:[250,424,490],stamp:[659,830,988,1318]}[kind]||[554];
   for(let i=0;i<notes.length;i++){
    const t=audio.currentTime+.073*i,o=audio.createOscillator(),g=audio.createGain();
    o.type=kind==='wood'?'triangle':'sine';o.frequency.value=notes[i];
    o.frequency.exponentialRampToValueAtTime(notes[i]*(kind==='off'?.72:kind==='wood'?.67:1.012),t+.125);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.129,t+.009);
    g.gain.exponentialRampToValueAtTime(.0001,t+.232);
    o.connect(g);g.connect(fx);o.start(t);o.stop(t+.25);
   }
  }catch(error){
   pref.fx=false;update();console.warn('操作音效暂不可用',{原因:error.name});
  }
 }
 // 背景中也关闭尚未播完的短音，处于暂停状态时不因触摸弹窗而恢复音乐。
 function pause(state){
  paused=!!state;
  if(fx)fx.gain.setTargetAtTime(pref.fx&&allowed()?.54:0,context.currentTime,.012);
  syncMusic();
 }
 // 点击后允许播放，首次进入不会擅自打断其他应用的声音。
 function activate(){
  if(document.hidden)return;
  if(active&&context?.state!=='suspended')return;
  active=true;pause(paused);
 }
 // 离开页面时终止音频，返回后以新手势为准。
 function leave(){active=false;pause(paused)}
 // 页面隐藏通常比窗口失焦更早发生，处理移动端切后台。
 function visibility(){if(document.hidden)leave()}
 // 统一刷新音乐按钮和图标，读屏提示同时显示下一次操作。
 function update(){
  for(const node of document.querySelectorAll('[data-icon]'))node.innerHTML=icon(node.dataset.icon);
  for(const node of document.querySelectorAll('[data-audio]')){
   const k=node.dataset.audio,tag=k==='music'?'配乐':'音效';
   node.setAttribute('aria-label',(pref[k]?'关闭':'开启')+tag);
   node.setAttribute('aria-pressed',String(pref[k]));
   node.title=tag+(pref[k]?'已开启':'已关闭');
   node.innerHTML=icon(k==='music'?'music':pref.fx?'sound':'muted');
  }
 }
 // 本站三个页面共用开关，不间接改动经典版原有的设置。
 function onClick(event){
  const node=event.target.closest('[data-audio]');
  if(!node)return;
  const key=node.dataset.audio;
  pref[key]=!pref[key];save('audio',pref);update();pause(paused);
  if(key==='fx'&&pref.fx)sound('tap');
 }
 // 从浏览器前进或返回缓存恢复时重新读取其他页面最近一次开关状态。
 function refresh(){
  const latest=read('audio');
  for(const k of ['music','fx'])if(typeof latest[k]==='boolean')pref[k]=latest[k];
  update();pause(paused);
 }
 // 对外交付的是本机可核验的三个里程碑，未完成时不虚构奖章。
 function progress(){
  const c=read('classic'),n=read('night'),p=read('cargo');
  const classicDone=Array.isArray(c.done)&&c.done.includes(1);
  const sealed=number(n.done,3),best=number(p.best);
  const stamps=[classicDone,sealed===3,best>=6];
  return {stamps,total:stamps.filter(Boolean).length,classicDone,sealed,best,last:number(c.last,50)||1};
 }
 document.addEventListener('pointerdown',activate,true);
 document.addEventListener('keydown',activate,true);
 document.addEventListener('click',onClick);
 window.addEventListener('blur',leave);
 window.addEventListener('pagehide',leave);
 document.addEventListener('visibilitychange',visibility);
 window.addEventListener('pageshow',refresh);
 update();
 return {icon,read,save,sound,pause,progress,number,get saved(){return canSave}};
})();
