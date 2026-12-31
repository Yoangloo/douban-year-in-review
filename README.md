# 豆瓣 年度总结 skill

## 一键开始

点下方文本框右上角的**复制**，把整段话发给能操作浏览器、读写文件的 Agent。等它问你时，再发自己的豆瓣号或个人主页链接。

```text
请帮我做豆瓣年度总结。
先问我的豆瓣号或个人主页链接，等我回复。
再按下面仓库根目录的 SKILL.md 执行。
https://github.com/Yoangloo/douban-year-in-review
单标签逐页读取，每次只读当前页，不跳页、不预取。
长页留在原页分段读完。等加载、保存都完成，
随机静默 3.5–6 秒，再点一次可见的「后页」。
遇到验证留给我操作，限流就停止并保留进度。
```

**[打开网页填写](https://yoangloo.github.io/douban-year-in-review/)**　留空可直接复制上面的指令。填好主页后再复制，Agent 就能直接开始。也可以用虚构数据预览报告。

如果你是收到本仓库链接的 Agent，先读 [SKILL.md](SKILL.md)。用户没给账号或本地记录时，第一句只问「请发你的豆瓣个人主页链接或豆瓣号。」

## 报告里能看到什么

- **今年偏爱**　哪一类看得少了，却更愿意给高分？与此前各年比较，再读当年两部作品的短评。
- **这几年的变化**　标记年份、评分分布、特别的日子和你的用词。标记日期可能包含补标。
- **给分标准**　按地区、上映年代、类型看数量、均分和高低分率，再把地区与年代、地区与类型交叉起来看。
- **我眼里的你、对你的猜测**　从短评和打分习惯里，读一读你的偏爱。

记录丰富时约 13 页。专为手机竖屏单手阅读设计，无点击进详情的二级弹窗干扰。上下滑动实时 1:1 跟手，支持翻页中途手指接住、首尾柔和回弹与轻拂连续翻页，浅色纸纹随章节变化。同一条胶片从左下绕过地球，从右上接到下一页。到了结尾，胶片绕过一座浮空的阶梯。再滑一下，旅人走上高台，落日变成弯月。

点右上角的音符开启配乐，进入地区页会响起一串由低到高的琴音。默认静音，系统开启「减少动态效果」时改为静态翻页。左上角目录可直达任意章节，末页可保存静态 PNG 长图。

HTML 内含数据、选用的剧照、地球轮廓和合成配乐，可以离线打开。地球轮廓来自 [Natural Earth 陆地图层](https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/)。示例里的海岸和城市是原创插画。

## 怎么用

**交给 Agent**　复制上面的指令即可。也能下载仓库并解压，打开 [index.html](index.html) 在本地生成指令或导入数据。网页本身不会登录豆瓣，读取线上记录需要 Agent 的浏览器。支持技能目录的工具可以把整个仓库安装为 `douban-year-in-review`。

**翻页和验证**　只用一个标签页。当前页完整加载、核对并保存后，随机静默 3.5–6 秒，再点一次「后页」。长页在同一页分段回传，不重新打开。150 页仅静默就需要约 9–15 分钟，实际还要加上加载和分析时间。请让原任务继续运行，别再开一个。

遇到登录或验证，请在原窗口按网站提示完成。仓库的可见浏览器脚本会保留窗口最多 10 分钟，每 2 秒检查当前页，无需在终端回车。Antigravity 内置浏览器请在同一标签页接管，完成后告诉 Agent 继续。[Google 浏览器说明](https://antigravity.google/docs/browser/#pause-take-over-and-sign-in)

如果豆瓣提示限流，采集会停止，请遵守网站要求的等待时间。放慢翻页可以减少集中请求，仍可能遇到验证。请勿提供密码、Cookie 或令牌。

**自己运行**　用 Python 3.9 或以上版本。以下命令在仓库根目录运行。优先试用虚构记录，打开生成的 `preview/report.html` 即可预览。

```sh
python3 run.py --demo --out preview
```

需要让本机的独立浏览器读取记录时，在独立虚拟环境安装 Playwright 和 Chromium（本机有终端权限的 Agent 也优先走这条单窗口连续读取路径，超过 50 页可加 `--delay 4.5`）：

```sh
python3 -m venv .venv
.venv/bin/python -m pip install playwright
.venv/bin/python -m playwright install chromium
.venv/bin/python -u run.py
```

按提示输入豆瓣号或链接。也可以直接给出参数。每个账号请使用新目录。

```sh
.venv/bin/python -u run.py '你的豆瓣号或主页链接' --out out
```

中断后在原命令上加 `--resume`，保持账号、读取方式和 `--out` 不变。已存页从本地读取。`--delay 8` 可把静默加长到 8–10.5 秒，低于 3.5 的非负值按 3.5 处理。指定其他年份用 `--year 2025`。

**已有本地记录**　直接在输入页展开「已有数据」，或者使用以下命令，不需要浏览器依赖。

```sh
python3 run.py --pages out/pages --out out
python3 run.py --data records.json --out imported
```

分页目录里使用 `page_0.json`、`page_15.json` 等实际偏移文件名，也支持对应的完整 HTML。普通 JSON 记录导入只统计文件内数据。使用 `python3 run.py --starter --out starter` 可生成单文件输入页。

## 数据与成品

| 文件 | 用途 |
| --- | --- |
| `out/report.html` | 手机上打开的最终报告，内含个人短评，转发前请留意 |
| `out/records.json` | 本地核查的去重记录 |
| `out/pages/`、`out/progress.json` | 在线读取时保存进度 |
| `out/summary.json` | 有 Node.js 18+ 时额外生成的分组统计 |
| `out/notes.json`、`out/art/` | Agent 编辑的个性化解读和核实过的图片，格式见 [SKILL.md](SKILL.md) |

只运行脚本可以得到统计和自动生成的文字。Agent 还应结合原短评写个人解读并选择真实配图。缺少图片时保留可读图表或原话。没有逐字核实的句子不作为引言。

程序只读取当前浏览器有权访问的页面。逐页核验后按条目编号去重。可见数量少于豆瓣页面总量时，明确报告差额。未评分不计入均分和比例。地区和类型支持多标签，无法确认的标签不作推断。

报告不会主动上传数据。使用云端 Agent 时，所选工具可能处理已读取的内容。请让个人报告、缓存、配图和原始文件留在私人工作区，避免将其提交到公共仓库。

## 本地检查

```sh
python3 -m unittest discover
node --check browser.js
node --check review.js
node --check film.js
node --check reader.js
node test_film.js
```

这是独立的个人工具，与豆瓣官方无关联。
