# 字体来源与许可

本目录四个字体均来自上游开源项目，随包分发的目的是保证**换机器后排版度量一致**——换字体会改变字宽与行高，标题可能溢出画面。

| 文件 | 字体 | 上游 | 许可 |
|---|---|---|---|
| `NotoSansSC.ttf` | Noto Sans SC（可变字重 100–900） | Google Fonts | SIL OFL 1.1 |
| `BebasNeue-Regular.ttf` | Bebas Neue | Google Fonts | SIL OFL 1.1 |
| `BarlowCondensed-Bold.ttf` | Barlow Condensed Bold | Google Fonts | SIL OFL 1.1 |
| `SmileySans.ttf` | 得意黑 Smiley Sans | atelier-anchor/smiley-sans | SIL OFL 1.1 |

## 在模板里怎么用

`index.html` 用 `@font-face` 声明三个别名，`film.js` 只引用别名：

- `FilmSans` → Noto Sans SC，中文标题与正文（**必须显式加载 900 字重，不用伪粗**）
- `FilmNum` → Bebas Neue，大数字与编号
- `FilmCond` → Barlow Condensed，英文小标题

`SmileySans.ttf` 是备选美术字，当前模板未启用，可删。

## 再分发注意

SIL OFL 1.1 允许随软件一起分发与嵌入，但要求：

1. 保留版权声明与许可声明（本文件即为此用）
2. **不得单独售卖字体文件本身**
3. 若修改字体，衍生字体不得使用原保留字体名（Reserved Font Name）

完整许可文本见 <https://openfontlicense.org>。若你的分发场景要求附带全文，请从上游仓库取 `OFL.txt` 一并放入本目录。

## 替换字体时

必须同步做三件事，否则一定会出问题：

1. 改 `index.html` 的 `@font-face` 路径与 `font-weight` 范围
2. 改 `film.js` 顶部 `document.fonts.load(...)` 里实际会用到的字重（数量与字符串都要对，字重字符串错了会静默失败，退化成系统字体）
3. 重跑 `render.mjs sample`，检查最长的那行标题有没有超出画布
