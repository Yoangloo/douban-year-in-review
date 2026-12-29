# 豆瓣 年度总结 skill

**请发你的豆瓣个人主页链接或豆瓣号。**

**[打开网页填写](https://yoangloo.github.io/douban-year-in-review/)**，复制生成的指令，发给能操作浏览器、读写文件的 Agent。网页也能直接预览一份虚构示例。

也可以只发本仓库的链接或下面这段话。Agent 会先问你的豆瓣号，再逐页读取可见的「看过」，生成一份能在手机上翻阅的年度报告。已附上豆瓣号时直接开始。

```text
请使用 https://github.com/Yoangloo/douban-year-in-review
先读取根目录 SKILL.md，按里面的步骤为我做豆瓣年度总结。
```

也可以下载仓库并解压，打开 [index.html](index.html)，填入主页或豆瓣号，再复制生成的指令。网页在本地生成指令和处理导入的数据。读取豆瓣跨站页面由 Agent 的浏览器完成。

## 报告里能看到什么

- **今年偏爱**　哪一类看得少了，却更愿意给高分？与此前各年比较，再读当年两部作品的短评。
- **这几年的变化**　标记年份、评分分布、特别的日子和你的用词。标记日期可能包含补标。
- **给分标准**　按地区、上映年代、类型看数量、均分和高低分率，再把地区与年代、地区与类型交叉起来看。点表格行或图中数字，可以查到具体作品。
- **我眼里的你**　从两段原话及几次选择读出你的习惯。点结尾的观察，回到对应的原始记录。

记录丰富时约 13 页。上下滑动一次翻一页，顶部目录和搜索可以直接查找，末页能保存 PNG 长图。HTML 自带数据和已选配图，可以离线打开。

## 怎么用

**交给 Agent**　按上面的提示直接发链接。支持技能目录的工具也可以把整个仓库作为一个名为 `douban-year-in-review` 的技能安装。跨平台执行说明和编辑规范都在 [SKILL.md](SKILL.md)。没有特定的模型、云服务或 API 密钥要求。需要宿主允许浏览器操作和文件输出。

**自己运行**　用 Python 3.9 或以上版本。以下命令在仓库根目录运行。优先试用虚构记录，打开生成的 `preview/report.html` 即可预览。

```sh
python3 run.py --demo --out preview
```

需要让本机的独立浏览器读取记录时，再安装 Playwright 和 Chromium。

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 run.py
```

按提示输入豆瓣号或链接。也可以直接给出参数。每个账号请使用新目录。

```sh
python3 run.py '你的豆瓣号或主页链接' --out out
```

中断后在相同命令后加 `--resume`，指定其他年份用 `--year 2025`。浏览器可能要求本人登录或完成验证。不要把密码、Cookie 或令牌发给 Agent。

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
node --check reader.js
```

这是独立的个人工具，与豆瓣官方无关联。
