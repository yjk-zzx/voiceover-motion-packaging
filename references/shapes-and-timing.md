# 形态系统、插值与层级

## 一、原片窗口的五种形态

`SHAPES` 里每个形态是一组 `rect = [x, y, w, h, 圆角, 边框宽]`，画布 1080×1920，顶部 112px 留给章节条。

| key | 几何 | 用在哪 |
|---|---|---|
| `full` | 0,112,1080,1808 | 开场、收束：原片铺满，包装字压在暗渐变上 |
| `left` | 0,112,440,782 | 左侧竖窗：真人在左，演示在右 |
| `bar` | 56,1500,968,300 | 底部横条：演示占主体，原片做配角 |
| `corner` | 720,140,300,533 | 右上角窗：演示为主，真人在角落 |
| `top` | 0,112,1080,560 | 顶部横幅：上下分屏，演示在下半屏 |

`SHAPE_SEQ` 把段落起点映射到形态：

```js
const SHAPE_SEQ = [
  { t:0,    key:'full'   },
  { t:19.1, key:'corner' },
  { t:29.6, key:'bar'    },
  { t:48.8, key:'corner' },
  { t:61.8, key:'top'    },
  { t:75.6, key:'full'   },
];
```

规律：**全幅只在开场和收束用**。中段如果长时间全幅，演示动画没有位置放，只能浮在视频上，观感就是"贴纸"。中段用局部形态，舞台才有空间。

## 二、几何插值（MORPH）

```js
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
```

三个要点：

1. 插值发生在**段边界之前**（`nxt.t-MORPH` 到 `nxt.t`），不是之后。窗口要提前飞到位，新段内容才在正确位置出现。
2. 圆角、边框宽也一起插值，否则过渡中途边框会跳变。
3. `key` 在 `p=0.75` 处切换，不是 0.5。层级、遮罩、阴影都挂在 key 上，切早了会在两个形态的中点闪一下。0.75 之后窗口已接近目标几何，切换看不出来。

## 三、段落可见区间（band）与交叉溶解

```js
function band(t, a, b, d = 0.6) {
  if (t < a || t > b) return 0;
  return Math.min(smooth((t - a) / d), smooth((b - t) / d));
}
```

`band` 返回 0–1 的包络：淡入 `[a, a+d]`、淡出 `[b-d, b]`。

**关键约束：相邻两段的 band 必须重叠 0.3 秒。** 做法是把上一段的 `b` 写成"下一段起点 + 0.3s"，淡入淡出距离 `d` 写 0.3：

```js
const u1=band(time,0.5,13.7,0.3);   // 13.7 = 13.4(下一段起点) + 0.3
const u2=band(time,13.4,19.4,0.3);  // 19.4 = 19.1 + 0.3
const u3=band(time,19.1,29.9,0.3);  // 29.9 = 29.6 + 0.3
```

如果按"1.0 秒淡出 + 边界才淡入"的直觉写法，边界处两段同时接近 0，会留下约 2 倍 d 的空场。实测出现过 1.6 秒黑场，观感像播放卡住。

## 四、层级

```
zIndex 0   pipFrame   原片窗口（仅 full 形态时）
zIndex 1   bakedMask  原片硬字幕遮罩（仅 full 形态时）
zIndex 2   stage      演示舞台
zIndex 7   pipFrame   原片窗口（局部形态时）
zIndex 9   top        顶部章节条
zIndex 10  front      字幕条
```

同一元素要按形态换 zIndex，这是唯一正确做法：

```js
const isFull = sh.key==='full';
pipFrame.style.zIndex = isFull ? '0' : '7';
```

为什么不能统一用一个值：

- 全幅时原片必须在下：否则演示舞台的标题被整块视频盖住（真实发生，样段全部正常，全片渲染才暴露，因为样段恰好取在标题已淡出的时刻）
- 局部时原片必须在上：否则演示卡片会盖住画中画窗口，窗口看起来"缺一块"

## 五、原片硬字幕遮罩（bakedMask）

原片自带白色硬字幕，通常在画面中下部（本片 y≈1170–1570）。新增字幕条也在底部，全幅形态下两层字幕同时出现。

```js
const bakedMask = document.createElement('div');
Object.assign(bakedMask.style, {
  position:'absolute', left:'0', top:'1170px', width:W+'px', height:'400px', zIndex:'1',
  background:'linear-gradient(180deg,rgba(4,5,7,0) 0%,rgba(4,5,7,.90) 28%,rgba(4,5,7,.985) 56%,rgba(4,5,7,1) 100%)',
  opacity:'0',
});
// renderAt 内：
setOp(bakedMask, isFull ? enter(time,0.8,1.0) : 0);
```

用渐变而非纯色块，避免一条明显的矩形边界。局部形态必须关掉——小窗里保留原片原貌是设计的一部分，观众能看出这是"原片窗口"。

## 六、原片画面跟随主时间轴

窗口里必须是**当前时刻**的原片画面，不是循环的开场片段。循环片段会导致"说到表格时画面还在讲开场"，是退回重做级别的问题。

```js
const srcT = Math.round(time*30)/30;   // 量化到源片 30fps 栅格
if(pip.readyState>=2 && Math.abs(pip.currentTime-srcT)>0.02) pip.currentTime = srcT;
```

量化是必需的：60fps 输出下每两帧共用同一源帧，不量化会触发两次真实 seek，画面来回抖一像素。`render.mjs` 里的 `__seekTo` 用同一套量化，保证截图时机与 `renderAt` 内部一致。

## 七、60fps 的真实收益

源片 30fps，视频画面部分在 60fps 成片里是每帧重复两次——这部分**不增加信息**。流畅度提升全部来自包装动画（窗口飞移、元素入场、插值、数值滚动）按 60fps 重新采样。

因此不要对"60fps 让视频更清晰"有期待；它的作用是把包装层从 30fps 的阶梯感变成连续运动。这也是唯一值得升帧率的原因。
