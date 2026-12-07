// ============================================================================
// 真人口播包装 · 演示动画模板（已在 84.54s / 1080x1920 / 60fps 成片上验证通过）
// ----------------------------------------------------------------------------
// 本文件是"底层演示 + 上层原片窗口"的完整实现，逐帧确定性：window.film.renderAt(秒)。
//
// 换项目时按顺序改这 7 处，其余结构不要动：
//   1. DUR          —— 改成你自己原片的时长（ffprobe 读容器时长，精确到 3 位小数）
//   2. SHAPES       —— 原片窗口的形态几何，一般沿用即可
//   3. SHAPE_SEQ    —— 每一段用哪种形态（t = 段落起点，必须与 CHAPTERS 对齐）
//   4. CHAPTERS     —— 顶部章节条：起止时间 / 编号 / 标题
//   5. renderAt 里 u1..u7 各段  —— 演示元素与入场时间（这是"讲什么演什么"的主体）
//   6. band() 的时间点     —— 段落可见区间，规则见 references/shapes-and-timing.md
//   7. pip.src      —— 指向你的原片（相对 index.html 的路径）
//
// 三条不可违反的约束（违反会出现已踩过的 bug）：
//   · 全幅形态下原片窗口 zIndex 必须为 0、舞台为 2，否则标题被视频盖死
//   · 全幅形态必须启用 bakedMask 压掉原片自带硬字幕，否则出现双字幕
//   · band 结束点必须 = 下一段起点 + 0.3s，否则段间出现约 1.6s 空场
// ============================================================================
import { CUES } from './subtitles.js';

const W = 1080, H = 1920, DUR = 84.54, FPS = 30;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
function band(t, a, b, d = 0.6) {
  if (t < a || t > b) return 0;
  return Math.min(smooth((t - a) / d), smooth((b - t) / d));
}
function enter(t, a, d = 0.6) { return easeOut((t - a) / d); }

const RED = '#ff5a1f', GOLD = '#f0b429', CYAN = '#4fd1e0';
const WHITE = '#fff', MUTED = '#9aa3b0';
const STROKE = '-1px -1px 0 #000,1px -1px 0 #000,-1px 1px 0 #000,1px 1px 0 #000,0 3px 16px rgba(0,0,0,.95)';

export async function createFilm(root) {
  root.innerHTML = '';
  Object.assign(root.style, { position:'relative', width:W+'px', height:H+'px', overflow:'hidden', background:'#08090b' });

  // 底层：内容演示舞台（zIndex 2：全幅形态下仍需压在视频之上，否则标题被视频盖住）
  const stage = document.createElement('div');
  Object.assign(stage.style, { position:'absolute', inset:'0', zIndex:'2',
    background:'radial-gradient(ellipse at 30% 40%,#14171d 0%,#08090b 62%)' });
  root.appendChild(stage);

  // 顶部章节条
  const top = document.createElement('div');
  Object.assign(top.style, { position:'absolute', inset:'0 0 auto 0', height:'112px', zIndex:'9',
    background:'linear-gradient(180deg,rgba(4,5,7,.96),rgba(4,5,7,0))', pointerEvents:'none' });
  root.appendChild(top);
  let chapMark, chapNo, chapTitle;

  // 原片视频窗口：几何随段落切换（全幅/分屏/横条/角窗/上下分屏），
  // 显示当前时刻对应的原视频真实画面（真人口播是人脸，B-roll 是现场画面）。
  const pipFrame = document.createElement('div');
  Object.assign(pipFrame.style, {
    position:'absolute', left:'0', top:'0', width:W+'px', height:H+'px', zIndex:'7',
    overflow:'hidden', opacity:'0', background:'#000',
    border:'0px solid '+RED, borderRadius:'0px',
    boxShadow:'none',
  });
  root.appendChild(pipFrame);
  const pip = document.createElement('video');
  pip.src = '../../inputs/source.mp4';
  pip.muted = true; pip.playsInline = true; pip.preload = 'auto'; pip.loop = false;
  Object.assign(pip.style, { position:'absolute', inset:'0', width:'100%', height:'100%', objectFit:'cover', objectPosition:'50% 30%' });
  pipFrame.appendChild(pip);
  let pipTag;

  // 原片自带硬字幕带遮罩：仅在"全幅"形态启用。
  // 全幅时原片铺满画面，其自带字幕会与新字幕条重复出现，故用底部渐变压掉。
  const bakedMask = document.createElement('div');
  Object.assign(bakedMask.style, {
    position:'absolute', left:'0', top:'1170px', width:W+'px', height:'400px', zIndex:'1',
    background:'linear-gradient(180deg,rgba(4,5,7,0) 0%,rgba(4,5,7,.90) 28%,rgba(4,5,7,.985) 56%,rgba(4,5,7,1) 100%)',
    opacity:'0', pointerEvents:'none',
  });
  root.appendChild(bakedMask);

  // 前景：字幕
  const front = document.createElement('div');
  Object.assign(front.style, { position:'absolute', inset:'0', zIndex:'10', pointerEvents:'none' });
  root.appendChild(front);

  await Promise.all([
    document.fonts.load('900 100px FilmSans','招聘场景'),
    document.fonts.load('700 40px FilmSans','自动收取简历'),
    document.fonts.load('400 90px FilmNum','16:00'),
    document.fonts.load('700 44px FilmCond','HR'),
  ]);
  await document.fonts.ready;

  const S = []; // 所有演示元素，renderAt 时统一复位
  function el(parent, tag, o) {
    const d = document.createElement(tag);
    const s = d.style;
    s.position = 'absolute';
    if (o.x != null) s.left = o.x + 'px'; else if (o.right != null) s.right = o.right + 'px';
    if (o.y != null) s.top = o.y + 'px'; else if (o.bottom != null) s.bottom = o.bottom + 'px';
    if (o.w != null) s.width = o.w + 'px';
    if (o.h != null) s.height = o.h + 'px';
    if (o.font) s.fontFamily = o.font;
    if (o.weight) s.fontWeight = o.weight;
    if (o.size) s.fontSize = o.size + 'px';
    if (o.lh) s.lineHeight = o.lh;
    if (o.color) s.color = o.color;
    if (o.bg) s.background = o.bg;
    if (o.r) s.borderRadius = o.r + 'px';
    if (o.border) s.border = o.border;
    if (o.shadow) s.boxShadow = o.shadow;
    if (o.tshadow) s.textShadow = o.tshadow;
    if (o.ls) s.letterSpacing = o.ls + 'px';
    if (o.align) s.textAlign = o.align;
    if (o.pad) s.padding = o.pad;
    if (o.rot) s.transform = `rotate(${o.rot}deg)`;
    if (o.nowrap) s.whiteSpace = 'nowrap';
    if (o.z) s.zIndex = o.z;
    if (o.text != null) d.textContent = o.text;
    s.opacity = '0';
    parent.appendChild(d);
    if (o.track !== false) S.push(d);
    return d;
  }
  function reg(e){ S.push(e); return e; }
  function setOp(e,v){ e.style.opacity = String(clamp(v,0,1)); }

  // 多形态剪辑拼接：每段给原片窗口不同的几何形态，与演示场景交替主导。
  // rect = [x, y, w, h, radius, borderWidth]；demo = 演示场景整体透明度
  const SHAPES = {
    full:   { rect:[0,112,W,H-112,0,0],            demo:1 },   // 全幅原片（开场/收束）
    left:   { rect:[0,112,440,782,12,3],           demo:1 },   // 左侧竖窗（真人对照）
    bar:    { rect:[56,1500,968,300,10,2],         demo:1 },   // 底部横条
    corner: { rect:[720,140,300,533,10,3],         demo:1 },   // 右上角窗
    top:    { rect:[0,112,W,560,0,0],              demo:1 },   // 顶部横幅（上下分屏）
  };
  // 段落 → 形态映射（与 CHAPTERS 对齐）
  const SHAPE_SEQ = [
    { t:0,    key:'full'   },  // U01 全幅真人
    { t:13.4, key:'full'   },  // U02 交接，仍全幅
    { t:19.1, key:'corner' },  // U03 痛点：角窗真人 + 演示为主
    { t:29.6, key:'bar'    },  // U04 自动处理：底部横条 + 演示为主
    { t:48.8, key:'corner' },  // U05 定时：角窗 + 时钟演示
    { t:61.8, key:'top'    },  // U06 人机分工：上原片 / 下演示
    { t:75.6, key:'full'   },  // U07 收束：全幅原片 + 大字
  ];
  // 形态过渡：在段边界前 MORPH 秒内，窗口几何从当前形态平滑插值到下一形态。
  // 层级（背景/窗口）在插值 75% 处切换，避开演示元素的淡出淡入重叠区。
  const MORPH = 0.9;
  function shapeAt(time){
    let i=0; for(let k=0;k<SHAPE_SEQ.length;k++) if(time>=SHAPE_SEQ[k].t) i=k;
    const cur=SHAPE_SEQ[i], nxt=SHAPE_SEQ[i+1];
    const A=SHAPES[cur.key];
    if(nxt && nxt.key!==cur.key && time>=nxt.t-MORPH && time<nxt.t){
      const p=smooth((time-(nxt.t-MORPH))/MORPH);
      const B=SHAPES[nxt.key];
      return { rect:A.rect.map((v,k)=>lerp(v,B.rect[k],p)), key:p<0.75?cur.key:nxt.key };
    }
    return { rect:A.rect, key:cur.key };
  }

  chapMark = el(top, 'div', { x:48,y:34,w:10,h:46,bg:RED,r:2 });
  chapNo = el(top, 'div', { x:76,y:32,font:'FilmNum',size:48,color:RED,text:'01' });
  chapTitle = el(top, 'div', { x:168,y:44,font:'FilmSans',weight:700,size:38,color:WHITE,text:'主题引入',shadow:STROKE });
  pipTag = el(pipFrame, 'div', { x:0,y:0,font:'FilmCond',weight:700,size:19,color:'#fff',
    text:'原片画面', bg:RED, pad:'7px 12px', ls:1, track:false });
  function move(e, op, dy=0, dx=0){ e.style.transform = `translate(${dx}px,${dy}px)` + (e.dataset.rot?` rotate(${e.dataset.rot}deg)`:''); setOp(e,op); }

  // 通用：简历卡片（头像 + 信息条）
  function resumeCard(x,y,rot,name,scale=1){
    const g = document.createElement('div');
    Object.assign(g.style,{ position:'absolute', left:x+'px', top:y+'px', width:(148*scale)+'px', height:(196*scale)+'px',
      background:'linear-gradient(155deg,#f4f6f8,#d9dee4)', borderRadius:'4px', boxSizing:'border-box',
      padding:(12*scale)+'px', boxShadow:'0 14px 32px rgba(0,0,0,.75)', opacity:'0' });
    g.dataset.rot = rot||0; g.style.transform=`rotate(${rot||0}deg)`;
    const av=document.createElement('div');
    Object.assign(av.style,{ width:(42*scale)+'px',height:(42*scale)+'px',borderRadius:'50%',background:'#aeb7c1',margin:'0 auto '+(10*scale)+'px'});
    g.appendChild(av);
    for(let i=0;i<4;i++){
      const ln=document.createElement('div');
      Object.assign(ln.style,{ height:(7*scale)+'px', borderRadius:'4px', background: i===0?'#5b6672':'#b9c1ca',
        width:(i===0?70:100-i*8)*scale+'%', margin:'0 auto '+(8*scale)+'px' });
      g.appendChild(ln);
    }
    const nm=document.createElement('div');
    nm.textContent=name;
    Object.assign(nm.style,{ position:'absolute', left:0, right:0, bottom:(6*scale)+'px', textAlign:'center',
      fontFamily:'FilmSans',fontWeight:700,fontSize:(17*scale)+'px',color:'#2b3440' });
    g.appendChild(nm);
    stage.appendChild(g); S.push(g); return g;
  }
  // 通用：引线标注（点 + 线 + 文字）
  function callout(x,y,angle,text,accent){
    const g=document.createElement('div');
    Object.assign(g.style,{ position:'absolute', left:x+'px', top:y+'px', width:'300px', height:'70px', opacity:'0' });
    const dot=document.createElement('div');
    Object.assign(dot.style,{ position:'absolute', left:'0', top:'30px', width:'10px',height:'10px',borderRadius:'50%',background:accent||RED });
    const ln=document.createElement('div');
    Object.assign(ln.style,{ position:'absolute', left:'10px', top:'34px', width:'46px',height:'2px',
      background:accent||RED, transformOrigin:'0 50%', transform:`rotate(${angle}deg)` });
    const tx=document.createElement('div');
    tx.textContent=text;
    Object.assign(tx.style,{ position:'absolute', left:'62px', top:'14px', width:'240px', fontFamily:'FilmSans',
      fontWeight:600, fontSize:'27px', color:WHITE, textShadow:STROKE, lineHeight:1.2 });
    g.appendChild(dot);g.appendChild(ln);g.appendChild(tx);
    stage.appendChild(g);S.push(g);return g;
  }

  // ===== U01 主题引入 =====
  const u1kick = el(stage,'div',{x:60,y:210,font:'FilmSans',weight:600,size:30,color:GOLD,text:'工作场景 · 应用分享',ls:3});
  const u1t1 = el(stage,'div',{x:60,y:270,font:'FilmSans',weight:900,size:92,color:WHITE,text:'WorkBuddy',tshadow:STROKE});
  const u1t2 = el(stage,'div',{x:60,y:388,font:'FilmSans',weight:900,size:84,color:RED,text:'× 招聘场景',tshadow:STROKE});
  const u1rule = el(stage,'div',{x:60,y:520,w:250,h:5,bg:RED});
  const u1sub = el(stage,'div',{x:60,y:556,font:'FilmSans',weight:600,size:40,color:WHITE,text:'把重复的工作交给 AI',tshadow:STROKE});

  // ===== U02 场景交接 =====
  const u2card = el(stage,'div',{x:60,y:430,w:640,h:250,bg:'rgba(18,22,28,.9)',border:'2px solid '+RED,r:12,shadow:'0 20px 50px rgba(0,0,0,.8)'});
  const u2cap = el(stage,'div',{x:60,y:370,font:'FilmCond',weight:700,size:30,color:RED,text:'分享人 · 人力资源部',ls:2});
  const u2t1 = el(stage,'div',{x:92,y:482,font:'FilmSans',weight:900,size:66,color:WHITE,text:'招聘管理场景'});
  const u2t2 = el(stage,'div',{x:92,y:572,font:'FilmSans',weight:500,size:38,color:MUTED,text:'WorkBuddy 的具体应用'});

  // ===== U03 现实痛点：邮箱散落简历 =====
  const u3mail = el(stage,'div',{x:60,y:470,w:620,h:470,bg:'rgba(20,24,30,.94)',border:'2px solid rgba(255,255,255,.18)',r:10,shadow:'0 24px 60px rgba(0,0,0,.8)'});
  const u3bar = el(stage,'div',{x:60,y:470,w:620,h:56,bg:'rgba(255,255,255,.07)',r:'10 10 0 0'});
  const u3bart = el(stage,'div',{x:82,y:486,font:'FilmCond',weight:700,size:25,color:MUTED,text:'收件箱  ·  招聘简历'});
  const u3dot = el(stage,'div',{x:630,y:490,w:14,h:14,bg:RED,r:7});
  const u3r = [
    resumeCard(96,566,-7,'张* · 本科'),
    resumeCard(258,556,5,'李* · 硕士'),
    resumeCard(420,572,-4,'王* · 本科'),
    resumeCard(150,660,8,'陈* · 3年'),
    resumeCard(330,668,-6,'刘* · 5年'),
  ];
  const u3c1 = callout(70,215,6,'简历分散在多个邮箱',RED);
  const u3c2 = callout(70,290,4,'初筛汇总耗费大量时间',GOLD);
  const u3c3 = callout(70,365,8,'筛选口径不统一',RED);

  // ===== U04 自动处理：职责→收取→初筛→表格 =====
  const steps = [
    { n:'01', t:'发送岗位职责' }, { n:'02', t:'自动收取简历' },
    { n:'03', t:'按条件初筛' }, { n:'04', t:'生成结构化表格' },
  ];
  const u4steps = steps.map((s,i)=>{
    const y=210+i*128;
    const card=el(stage,'div',{x:56,y,w:660,h:104,bg:'rgba(20,24,30,.9)',border:'2px solid rgba(255,255,255,.14)',r:10});
    const num=el(stage,'div',{x:78,y:y+22,font:'FilmNum',size:56,color:GOLD,text:s.n});
    const tx=el(stage,'div',{x:176,y:y+32,font:'FilmSans',weight:700,size:42,color:WHITE,text:s.t});
    return {card,num,tx};
  });
  // 表格（下方，逐行生成）
  const u4tbl = el(stage,'div',{x:56,y:772,w:968,h:520,bg:'rgba(16,20,26,.94)',border:'2px solid '+RED,r:10,shadow:'0 24px 60px rgba(0,0,0,.8)'});
  const u4cap = el(stage,'div',{x:78,y:792,font:'FilmCond',weight:700,size:26,color:RED,text:'结构化简历表 · 汇总表',ls:2});
  const heads=['姓名','学历','经验','匹配度'];
  const u4head = heads.map((h,i)=>el(stage,'div',{x:88+i*232,y:842,w:210,font:'FilmSans',weight:700,size:28,color:GOLD,text:h,bg:'rgba(240,180,41,.10)',pad:'8px 12px'}));
  const rows=[
    ['张*','本科','3 年','高'],['李*','硕士','5 年','高'],['王*','本科','2 年','中'],['陈*','本科','4 年','高'],
  ];
  const u4rows = rows.map((r,ri)=>r.map((c,ci)=>el(stage,'div',{
    x:88+ci*232,y:910+ri*88,w:210,font:'FilmSans',weight:ci===3?700:500,size:28,
    color:ci===3&&c==='高'?RED:WHITE,text:c,pad:'8px 12px',bg:ri%2?'rgba(255,255,255,.03)':'transparent'
  })));
  // 飞入简历（02步：从邮箱飞向工作台）
  const u4fly = [resumeCard(760,250,-8,'简历'),resumeCard(790,470,6,'简历'),resumeCard(740,690,-4,'简历')];

  // ===== U05 定时推送：时钟 + 16:00 + 推送链 =====
  const u5ring = el(stage,'div',{x:120,y:250,w:420,h:420,bg:'transparent',border:'14px solid rgba(255,255,255,.16)',r:210});
  const u5ring2 = el(stage,'div',{x:150,y:280,w:360,h:360,bg:'transparent',border:'3px dashed '+GOLD,r:180});
  const u5hand = el(stage,'div',{x:326,y:330,w:8,h:150,bg:RED,r:4});
  u5hand.dataset.rot='0';
  u5hand.style.transformOrigin='50% 100%';
  const u5center = el(stage,'div',{x:290,y:400,w:80,h:80,bg:RED,r:40,shadow:'0 0 40px '+RED});
  const u5num = el(stage,'div',{x:0,y:250,w:740,font:'FilmNum',size:150,color:GOLD,text:'08:00',align:'right',tshadow:'0 8px 30px rgba(0,0,0,.9)'});
  const u5tag = el(stage,'div',{x:0,y:430,w:740,font:'FilmSans',weight:700,size:34,color:WHITE,text:'每天下午 4 点',align:'right',tshadow:STROKE});
  const u5flow = el(stage,'div',{x:120,y:740,w:840,h:6,bg:'rgba(255,255,255,.18)',r:3});
  const u5spark = el(stage,'div',{x:120,y:730,w:26,h:26,bg:RED,r:13,shadow:'0 0 24px '+RED});
  const u5src = el(stage,'div',{x:80,y:790,w:250,h:170,bg:'rgba(20,24,30,.92)',border:'2px solid '+GOLD,r:10});
  const u5srct = el(stage,'div',{x:100,y:840,w:210,font:'FilmSans',weight:700,size:32,color:WHITE,text:'汇总表',align:'center'});
  const u5dst = el(stage,'div',{x:750,y:790,w:250,h:170,bg:'rgba(20,24,30,.92)',border:'2px solid '+RED,r:10});
  const u5dstt = el(stage,'div',{x:770,y:830,w:210,font:'FilmSans',weight:700,size:30,color:WHITE,text:'部门负责人',align:'center'});
  const u5dsts = el(stage,'div',{x:770,y:884,w:210,font:'FilmSans',weight:500,size:24,color:MUTED,text:'二次筛选',align:'center'});

  // ===== U06 人机分工：三卡 + 引线（顶部横幅原片下方 y>680） =====
  const u6cap = el(stage,'div',{x:60,y:710,font:'FilmCond',weight:700,size:30,color:RED,text:'AI 负责 · 初筛 / 汇总 / 触达',ls:2});
  const u6ai = ['初步筛选','信息汇总','及时触达'].map((t,i)=>{
    const x=60+i*224;
    const card=el(stage,'div',{x,y:756,w:206,h:300,bg:'rgba(20,24,30,.92)',border:'2px solid '+CYAN,r:10});
    const head=el(stage,'div',{x:x+73,y:778,w:52,h:52,bg:CYAN,r:26});
    const body=el(stage,'div',{x:x+56,y:840,w:94,h:100,bg:'rgba(79,209,224,.35)',r:'50 50 8 8'});
    const lab=el(stage,'div',{x:x+10,y:960,w:186,font:'FilmSans',weight:700,size:28,color:WHITE,text:t,align:'center'});
    return {card,head,body,lab};
  });
  const u6call = callout(70,1070,3,'AI 处理重复工作',CYAN);
  const u6div = el(stage,'div',{x:60,y:1130,w:600,h:2,bg:'rgba(255,255,255,.18)'});
  const u6hr = el(stage,'div',{x:60,y:1160,w:628,h:200,bg:'rgba(20,24,30,.9)',border:'2px solid '+RED,r:10});
  const u6hrhead = el(stage,'div',{x:88,y:1178,font:'FilmCond',weight:700,size:26,color:RED,text:'人 负责',ls:2});
  const u6hrt = el(stage,'div',{x:88,y:1214,font:'FilmSans',weight:900,size:48,color:WHITE,text:'最终录用判断'});
  const u6hrs = el(stage,'div',{x:88,y:1282,font:'FilmSans',weight:500,size:26,color:MUTED,text:'人力资源部 + 业务部门负责人'});

  // ===== U07 价值收束 =====
  const u7dim = el(stage,'div',{x:0,y:0,w:W,h:H,bg:'linear-gradient(180deg,rgba(5,6,8,.72),rgba(5,6,8,.58) 45%,rgba(5,6,8,.82))'});
  const u7a = el(stage,'div',{x:64,y:400,font:'FilmSans',weight:500,size:52,color:MUTED,text:'重复简单的工作'});
  const u7b = el(stage,'div',{x:64,y:478,font:'FilmSans',weight:900,size:80,color:RED,text:'交给 WorkBuddy',tshadow:STROKE});
  const u7c = el(stage,'div',{x:64,y:660,font:'FilmSans',weight:500,size:58,color:WHITE,text:'让人力的工作'});
  const u7d = el(stage,'div',{x:64,y:744,font:'FilmSans',weight:900,size:78,color:GOLD,text:'聚焦在人的身上',tshadow:STROKE});

  const subbar = el(front,'div',{x:0,y:1512,w:W,h:330,bg:'linear-gradient(180deg,rgba(4,5,7,.62),rgba(4,5,7,.94) 42%,rgba(4,5,7,.97) 100%)'});
  const subEl = el(front,'div',{x:56,y:1584,w:968,font:'FilmSans',weight:700,size:46,color:WHITE,align:'center',lh:1.35,tshadow:STROKE});

  const CHAPTERS=[[0.5,13.4,'01','主题引入'],[13.4,19,'02','场景交接'],[19.1,29.2,'03','现实痛点'],
    [29.6,48.3,'04','自动处理'],[48.8,61.4,'05','定时推送'],[61.8,75.3,'06','人机分工'],[75.6,83.94,'07','价值收束']];

  function setSubtitle(time){
    const cue=CUES.find(c=>time>=c[0]&&time<c[1]);
    if(!cue){ subEl.textContent=''; setOp(subEl,0); return; }
    subEl.innerHTML=cue[2].map(([t,a])=>`<span style="color:${a?RED:'#fff'}">${t}</span>`).join('');
    setOp(subEl,1);
  }

  function renderAt(time){
    time=clamp(time,0,DUR);
    S.forEach(e=>setOp(e,0));

    // 多形态：原片窗口几何随段落切换
    const sh=shapeAt(time);
    const r=sh.rect;
    pipFrame.style.left=r[0]+'px'; pipFrame.style.top=r[1]+'px';
    pipFrame.style.width=r[2]+'px'; pipFrame.style.height=r[3]+'px';
    pipFrame.style.borderRadius=r[4]+'px';
    pipFrame.style.borderWidth=r[5]+'px';
    // full 形态原片沉到最底层当背景（stage 在其上，标题才不会被盖住）；
    // 其它形态浮在演示之上当窗口。
    const isFull = sh.key==='full';
    pipFrame.style.zIndex = isFull ? '0' : '7';
    // 全幅时压掉原片自带硬字幕，避免与新字幕条重复；局部窗口保留原片原貌。
    setOp(bakedMask, isFull ? enter(time,0.8,1.0) : 0);
    // 全幅时视频作为背景铺满、不描边；局部形态才有边框和阴影
    pipFrame.style.boxShadow = isFull ? 'none' : '0 20px 56px rgba(0,0,0,.92), 0 0 0 5px rgba(255,90,31,.08)';
    pip.style.objectFit = 'cover';
    pip.style.objectPosition = '50% 30%';
    // 演示舞台：全幅形态用暗渐变（让叠字可读），局部形态用近黑（演示为主）
    stage.style.background = isFull
      ? 'linear-gradient(180deg,rgba(6,7,9,.55) 0%,rgba(6,7,9,.12) 30%,rgba(6,7,9,.10) 55%,rgba(6,7,9,.62) 100%)'
      : 'radial-gradient(ellipse at 30% 40%,#14171d 0%,#08090b 62%)';

    // 源片 30fps：把定位量化到源帧栅格，60fps 输出时每两帧共享同一源画面，
    // 既保证画面与时间的精确对应，也避免逐帧 seek 造成的抖动。
    const srcT=Math.round(time*30)/30;
    if(pip.readyState>=2 && Math.abs(pip.currentTime-srcT)>0.02) pip.currentTime=srcT;
    setOp(pipFrame, enter(time,0.8,1.0));

    // 章节条
    const chap=CHAPTERS.find(c=>time>=c[0]&&time<=c[1]);
    if(chap){ setOp(chapMark,0.96);setOp(chapNo,0.96);setOp(chapTitle,0.96);chapNo.textContent=chap[2];chapTitle.textContent=chap[3]; }

    // U01
    const u1=band(time,0.5,13.7,0.3);
    if(u1>0){ const a=enter(time,0.8,0.9),b=enter(time,1.8,0.9),c=enter(time,2.6,0.8);
      move(u1kick,u1*a,20);move(u1t1,u1*b,40);move(u1t2,u1*c,44);move(u1rule,u1*c,18);move(u1sub,u1*enter(time,3.4,0.8),24); }

    // U02
    const u2=band(time,13.4,19.4,0.3);
    if(u2>0){ const a=enter(time,13.7,0.7),b=enter(time,14.5,0.8);
      setOp(u2card,u2*a);move(u2cap,u2*a,20);move(u2t1,u2*b,26);move(u2t2,u2*enter(time,15.6,0.8),22); }

    // U03 痛点：简历飞入 + 标注
    const u3=band(time,19.1,29.9,0.3);
    if(u3>0){
      setOp(u3mail,u3*enter(time,19.3,0.7));setOp(u3bar,u3*enter(time,19.3,0.7));
      setOp(u3bart,u3*enter(time,19.5,0.7));setOp(u3dot,u3*enter(time,19.6,0.7));
      u3r.forEach((r,i)=>{ const a=enter(time,20.2+i*0.55,0.5);move(r,u3*a,(1-a)*90,(1-a)*50); });
      move(u3c1,u3*enter(time,22.8,0.6),16);move(u3c2,u3*enter(time,24.3,0.6),16);move(u3c3,u3*enter(time,26.0,0.6),16);
    }

    // U04 自动处理：步骤依次点亮 + 表格生成 + 简历飞入
    const u4=band(time,29.6,49.1,0.3);
    if(u4>0){
      u4steps.forEach((s,i)=>{
        const a=enter(time,29.8+i*0.4,0.6);
        setOp(s.card,u4*a);move(s.num,u4*a,14);move(s.tx,u4*a,14);
        if(time>=29.8+i*0.4+0.3) s.card.style.border='2px solid '+GOLD;
        else s.card.style.border='2px solid rgba(255,255,255,.14)';
      });
      const tbl=enter(time,41.8,0.7);
      setOp(u4tbl,u4*tbl);setOp(u4cap,u4*tbl);
      u4head.forEach(h=>setOp(h,u4*enter(time,42.2,0.5)));
      u4rows.forEach((row,ri)=>row.forEach(c=>setOp(c,u4*enter(time,43.0+ri*0.7,0.5))));
      u4fly.forEach((f,i)=>{ const a=enter(time,35.4+i*0.5,0.5),end=band(time,35.4+i*0.5,39.4,0.4);
        move(f,u4*a*end,(1-a)*60,-a*(120+i*40)); });
    }

    // U05 定时推送：指针转动 + 数字滚动 + 推送链
    const u5=band(time,48.8,62.1,0.3);
    if(u5>0){
      const a=enter(time,49.0,0.7);
      setOp(u5ring,u5*a);setOp(u5ring2,u5*a);setOp(u5center,u5*a);
      u5hand.style.transform=`rotate(${(time-49)*40}deg)`;setOp(u5hand,u5*a);
      if(time<54.1) u5num.textContent='08:00';
      else if(time<55.6){ const h=Math.round(lerp(8,16,easeOut((time-54.1)/1.5)));u5num.textContent=String(h).padStart(2,'0')+':00'; }
      else u5num.textContent='16:00';
      setOp(u5num,u5*enter(time,53.9,0.6));setOp(u5tag,u5*enter(time,56.2,0.6));
      setOp(u5flow,u5*enter(time,56.6,0.6));
      const ph=(time-56.6)/2.2; u5spark.style.left=(120+clamp(ph,0,1)*840)+'px';setOp(u5spark,u5*band(time,56.6,59.2,0.3));
      setOp(u5src,u5*enter(time,56.8,0.6));setOp(u5srct,u5*enter(time,56.8,0.6));
      setOp(u5dst,u5*enter(time,58.6,0.6));setOp(u5dstt,u5*enter(time,58.6,0.6));setOp(u5dsts,u5*enter(time,59.0,0.6));
    }

    // U06 人机分工：三卡 + 引线 + 人侧
    const u6=band(time,61.8,75.9,0.3);
    if(u6>0){
      setOp(u6cap,u6*enter(time,62.0,0.7));
      u6ai.forEach((c,i)=>{ const a=enter(time,62.5+i*0.7,0.6);
        setOp(c.card,u6*a);setOp(c.head,u6*a);setOp(c.body,u6*a);move(c.lab,u6*a,14); });
      move(u6call,u6*enter(time,65.2,0.6),14);
      setOp(u6div,u6*enter(time,67.5,0.6));
      setOp(u6hr,u6*enter(time,68.2,0.7));setOp(u6hrhead,u6*enter(time,68.5,0.6));
      move(u6hrt,u6*enter(time,69.2,0.7),22);move(u6hrs,u6*enter(time,70.2,0.7),18);
    }

    // U07 价值收束
    const u7=band(time,75.6,83.94,0.5);
    if(u7>0){
      setOp(u7dim,u7*0.9);
      move(u7a,u7*enter(time,75.9,0.7),24);move(u7b,u7*enter(time,77.2,0.8),32);
      move(u7c,u7*enter(time,78.8,0.7),28);move(u7d,u7*enter(time,80.2,0.9),38);
    }

    // 字幕（U07 大字段不显示）
    if(time<75.4){ setOp(subbar,0.95);setSubtitle(time); }
    else { setOp(subbar,0);setOp(subEl,0); }

    return [Math.round(time*1000)/1000,DUR,FPS];
  }

  renderAt(0);
  return { ready:true, duration:DUR, fps:FPS, renderAt };
}
