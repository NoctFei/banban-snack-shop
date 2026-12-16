'use strict';
// 《半半的午后》为四拍、每分钟 96 拍。每组八小节，四段依次呈现、变化、对答、再现。
// 旋律记号是小节内的十六分音符位置、音名与八度、延音格数。旋律的间隙给操作提示留出听觉空间。
const songBars=[
 ['F2','A3 C4 E4 G4','2:A4:2 5:C5:2 8:D5:3 12:C5:2 14:A4:2'],
 ['D2','F3 A3 C4 E4','0:G4:3 4:F4:5 11:A4:2 14:C5:2'],
 ['G2','F3 Bb3 D4 A4','0:Bb4:3 4:A4:2 7:G4:4 12:D5:2'],
 ['C2','E3 Bb3 D4 G4','0:C5:5 8:G4:3 12:E4:2'],
 ['A2','G3 C4 E4 A4','2:A4:2 5:C5:2 8:E5:3 12:D5:2 14:C5:2'],
 ['D2','F3 A3 C4 E4','0:A4:4 6:G4:2 8:F4:5'],
 ['G2','F3 Bb3 C4 D4','0:G4:2 3:A4:2 6:Bb4:4 11:A4:2 14:G4:2'],
 ['C2','E3 G3 Bb3 D4','0:E4:5 8:C4:4'],
 ['F2','A3 C4 E4 G4','2:A4:2 5:C5:2 8:D5:3 11:F5:2 14:E5:2'],
 ['A2','G3 C4 E4 A4','0:C5:6 9:A4:2 12:G4:3'],
 ['Bb2','F3 A3 C4 D4','0:Bb4:2 3:A4:2 6:F4:2 8:D4:4 14:F4:2'],
 ['C2','E3 G3 Bb3 D4','0:G4:5 8:E4:3 12:C4:2'],
 ['D2','F3 A3 C4 E4','0:F4:2 3:G4:2 6:A4:3 10:C5:2 12:D5:3'],
 ['A2','G3 C4 E4 A4','0:E5:4 6:C5:2 8:A4:4'],
 ['Bb2','F3 A3 C4 D4','2:Bb4:2 4:G4:2 7:F4:4 12:D4:3'],
 ['C2','F3 G3 Bb3 D4','0:E4:5 7:G4:2 10:C5:4'],
 ['Bb2','F3 A3 C4 D4','0:D5:5 7:Bb4:2 10:F4:3'],
 ['A2','F3 A3 C4 E4','0:C5:3 4:A4:2 7:F4:4'],
 ['G2','F3 Bb3 D4 A4','1:D4:3 5:F4:2 8:G4:3 12:A4:2 14:Bb4:2'],
 ['C2','E3 G3 Bb3 D4','0:G4:6 12:E4:3'],
 ['Bb2','F3 A3 C4 D4','0:D5:4 7:C5:3 12:Bb4:2'],
 ['A2','G3 C4 E4 A4','0:A4:5 8:G4:3 13:E4:2'],
 ['G2','F3 Bb3 D4 A4','0:F4:4 7:G4:2 10:Bb4:3'],
 ['C2','E3 Bb3 D4 G4','0:G4:4 8:C5:3 12:E5:2'],
 ['F2','A3 C4 E4 G4','2:A4:2 5:C5:2 8:D5:3 12:C5:2 14:A4:2'],
 ['D2','F3 A3 C4 E4','0:G4:3 4:F4:5 10:A4:2 12:C5:2 14:D5:2'],
 ['G2','F3 Bb3 D4 A4','0:Bb4:4 6:A4:2 8:G4:3 12:D5:3'],
 ['C2','E3 Bb3 D4 G4','0:C5:6 9:G4:2 12:E4:3'],
 ['A2','G3 C4 E4 A4','0:A4:2 3:C5:2 6:E5:3 10:D5:2 12:C5:3'],
 ['D2','F3 A3 C4 E4','0:A4:3 4:G4:2 8:F4:5'],
 ['G2','F3 Bb3 D4 A4','0:D4:2 3:F4:2 6:G4:4 11:A4:2 14:G4:2'],
 ['C2','E3 G3 Bb3 D4','0:E4:3 4:C4:3 8:G4:3 14:E4:1']
];
const beat=60/96,barTime=beat*4,songLength=barTime*songBars.length;
// 解析乐谱音名，升降音高沿用十二平均律，所有波形均在本机合成。
function pitch(name){
 const degree={C:0,D:2,E:4,F:5,G:7,A:9,B:11}[name[0]];
 return 440*2**(((Number(name.at(-1))+1)*12+degree-(name.includes('b')?1:0)-69)/12);
}
// 直接写入立体声采样，避免离线音频图同时管理数千个振荡器。每四小节让出主线程供触屏交互。
async function renderSong(){
 const hz=24000,pre=barTime*2,total=Math.round((pre+songLength)*hz);
 const left=new Float32Array(total),right=new Float32Array(total);
 const patches={
  wood:[[1,1,1],[2,.19,.6],[3.98,.112,.29],[6.01,.03,.15]],
  keys:[[1,1,1],[2,.21,.49],[3,.075,.3]],
  bass:[[1,1,1],[2,.33,.52],[3,.1,.38]],
  pluck:[[1,1,1],[2,.32,.45],[3,.15,.38],[4,.055,.17]],
  bell:[[1,1,1],[2.995,.15,.43],[4.11,.056,.28]],
  tap:[[1,1,1],[1.61,.26,.55]]
 };
// 用二阶递推生成正弦波；各泛音只在起音和衰减阶段更新包络，避免逐采样调用三角函数。
 function play(kind,frequency,t,len,level,pan){
  const theta=(1+pan)*Math.PI/4,l=Math.cos(theta),r=Math.sin(theta);
  const attack=Math.round((kind==='keys'?.025:kind==='bass'?.019:kind==='tap'?.003:.008)*hz);
  const offset=Math.round(t*hz);
  for(const [mul,ratio,decay] of patches[kind]){
   const phase=2*Math.PI*frequency*mul/hz,coef=2*Math.cos(phase);
   const frames=Math.min(total-offset,Math.round(len*decay*hz));
   const max=level*ratio,fall=Math.exp(Math.log(.000012/max)/Math.max(1,frames-attack));
   let a=-Math.sin(phase),b=0,env=0;
   for(let j=0;j<frames;j++){
    env=j<attack?max*j/attack:j===attack?max:env*fall;
    const sample=b*env;
    left[offset+j]+=l*sample;right[offset+j]+=r*sample;
    const next=coef*b-a;a=b;b=next;
   }
  }
 }
 // 固定种子的轻刷噪声，每次打开都与独立试听文件保持相同的节奏和力度。
 const data=new Float32Array(Math.ceil(.15*hz));
 let rng=9031,previous=0;
 for(let j=0;j<data.length;j++){
  rng=(1664525*rng+1013904223)>>>0;
  const raw=rng/2147483648-1;
  data[j]=(raw-previous)*.48*Math.min(1,j/130)*Math.exp(-j/570);
  previous=raw;
 }
 // 沙锤使用同一段经高通处理的轻刷声，左右声道等量混合。
 function shake(t,level){
  const offset=Math.round(t*hz);
  for(let i=0;i<data.length&&offset+i<total;i++){
   left[offset+i]+=data[i]*level*.45;right[offset+i]+=data[i]*level*.45;
  }
 }
 // 保证首次合成时可在主线程响应关闭、暂停或切换页面。
 function yieldAudio(done){setTimeout(done,0)}
 for(let b=-2;b<songBars.length;b++){
  if(b>=0&&b%4===0)await new Promise(yieldAudio);
  const n=(b+songBars.length)%songBars.length,[base,harmony,melody]=songBars[n];
  const now=pre+b*barTime,root=pitch(base),chord=harmony.split(' '),bridge=n>=16&&n<24;
  // 八分音符采用轻微摇摆。落拍和切分处力度不同，不依赖浏览器主线程计时。
  function timeAt(step){return now+step*beat/4+(step%4===2?.038:step%4===3?.013:0)}
  play('bass',root,now,1.95,.191,-.03);
  play('bass',root*(n%4===3?2:1.5),timeAt(8),1.39,.117,.03);
  if(n%4===1||n%4===3)play('bass',root*2,timeAt(14),.65,.077,0);
  for(let k=0;k<4;k++){
   play('keys',pitch(chord[k]),now+.015*k,3.1,.065,-.37+k*.21);
   if(n%2===0)play('keys',pitch(chord[k]),timeAt(10)+.018*k,1.17,.038,-.1+k*.09);
  }
  const pick=bridge?[0,6,9,12]:[2,6,10,14];
  for(let j=0;j<pick.length;j++){
   const k=[1,3,2,0][(j+n%2)%4];
   play('pluck',pitch(chord[k])*(bridge?2:1),timeAt(pick[j])+.011,.91,bridge?.054:.056,j%2?.42:-.42);
  }
  for(const event of melody.split(' ')){
   const [slot,toneName,units]=event.split(':'),s=Number(slot),t=timeAt(s);
   const length=.8+Number(units)*.17;
   play(bridge?'keys':'wood',pitch(toneName),t,length,bridge?.183:.167,(n%2?-.075:.065));
   if((n>=8&&n<=11||n>=24)&&s%4===0&&s<9)play('bell',pitch(toneName)*2,t+.026,length+.62,.026,.28);
  }
  if(n%4===3&&n!==31)play('bell',pitch(chord[2])*2,timeAt(14),1.5,.049,-.22);
  if(n!==31){
   for(let j=0;j<4;j++){
    if(!bridge||j%2===0)shake(timeAt(4*j+2),j%2?.034:.023);
    if(j%2===1&&!bridge)play('tap',672,timeAt(j*4),.14,.044,-.14);
    if(j%2===0&&n>1)play('tap',108,timeAt(j*4),.39,.057,.08);
   }
  }
 }
 const length=Math.round(songLength*hz),begin=total-length;
 const loop=new AudioBuffer({numberOfChannels:2,length,sampleRate:hz});
 const l=loop.getChannelData(0),r=loop.getChannelData(1);
 // 借用末尾两个小节作为预卷，三个短反射在循环边缘与旋律连续。
 let L=0,R=0;
 for(let i=0;i<total;i++){
  L+=.78*(left[i]-L);R+=.78*(right[i]-R);
  left[i]=L;right[i]=R;
  if(i<begin)continue;
  const j=i-begin;
  l[j]=.57*(L+.086*right[i-2112]+.044*left[i-3672]+.04*right[i-11280]);
  r[j]=.57*(R+.043*right[i-2112]+.078*left[i-3672]+.034*left[i-11280]);
 }
 return loop;
}
