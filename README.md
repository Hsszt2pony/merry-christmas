# ❄ 一片只属于你的雪 · Merry Christmas 2026

> 世界上没有两片相同的雪花。这一片，是用你的名字长出来的。

一张雪夜圣诞贺卡网页：

1. 雪夜里，**轻触屏幕，接住一片雪**
2. 它落到掌心，在你眼前**一点点长出冰晶**：花纹由朋友的名字决定，换一个字就是另一片雪
3. 雪花飞上树顶变成星星，一棵旋转的**灯光树从下往上亮起**（灯的配色也由名字决定）
4. 祝福一个字一个字地写出来
5. 背景是用 Web Audio 现场合成的**音乐盒《平安夜》**（右上角 ♪ 可关）
6. 可以**保存自己的雪花**为图片，上面带有唯一编号

移动鼠标或手指滑动会起风，点击屏幕会撒下一把雪，雪落在地上会慢慢积起来。

## 给朋友做链接

打开 `make.html`，填名字、祝福、署名，复制生成的链接发给他。祝福编码在链接 `#` 后面，不会发送到服务器。

也可以手写简单链接：

```
index.html?to=小满&from=阿杰&msg=新年快乐
```

## 发布到 GitHub Pages

```bash
git add . && git commit -m "Merry Christmas"
git remote add origin https://github.com/<你的用户名>/merry-christmas.git
git push -u origin main
```

在仓库 Settings → Pages 里选择 `main` 分支、根目录，等一两分钟，就能在 `https://<你的用户名>.github.io/merry-christmas/make.html` 生成链接了。

## 文件

| 文件 | 作用 |
|---|---|
| `index.html` | 贺卡页面 |
| `make.html` | 生成专属链接、预览雪花 |
| `js/snowflake.js` | 雪花生成器（名字 → 种子 → 冰晶结构）、链接编码 |
| `js/card.js` | 动画、灯光树、积雪、音乐盒、保存图片 |

纯 HTML + Canvas，不依赖任何库或外部字体，国内打开不受影响。
