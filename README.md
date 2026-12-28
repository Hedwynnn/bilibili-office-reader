<p align="center">
  <img src="./assets/readme-banner.png" alt="Bilibili Office Reader — Read the feed. Keep your focus." width="100%">
</p>

<h1 align="center">Bilibili Office Reader</h1>

<p align="center">
  <a href="https://github.com/Hedwynnn/bilibili-office-reader/releases/tag/v1.3.1"><img alt="Version 1.3.1" src="https://img.shields.io/badge/version-1.3.1-ef7f72"></a>
  <a href="./LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-566273"></a>
  <a href="https://t.bilibili.com/"><img alt="Bilibili dynamics" src="https://img.shields.io/badge/runs%20on-t.bilibili.com-2f3845"></a>
</p>

<p align="center"><strong>Read the feed. Keep your focus.</strong></p>

上班的时候，只是想瞄两眼关注的 UP 今天又发表了什么高见，却不想先迎接满屏封面、图片、视频和热闹到飞起的按钮——于是就有了这个脚本。

**Bilibili Office Reader** 会把 B 站动态页收拾成一份安静的纯文字信息流：财经观点、赛事锐评、长文碎碎念，都可以像读资料一样慢慢看。页面清爽一点，注意力就能多留一会儿。至于你读的到底是不是工作资料，只有你自己知道。

它不打算把 B 站变成另一个复杂客户端，只想认真做好一件小事：让摸鱼也可以低调、顺手、有条理。

> 本项目是非官方第三方用户脚本，与哔哩哔哩及其关联公司无隶属或合作关系。“哔哩哔哩”和“Bilibili”是其各自权利人的商标。

## 宽屏阅读

<p align="center">
  <img src="./assets/reader-preview.png" alt="阅读器宽屏预览，左侧切换分组，中间读动态，右侧看评论" width="100%">
</p>

<p align="center"><em>v1.3.0 离线预览，动态和评论均为虚构。封面和花哨组件先下班，正文留下来继续值班。</em></p>

## 功能

- 隐藏封面、图片和复杂界面，以纯文字列表展示动态。
- 自动去重，并过滤空动态、直播通知和无法查看的充电专属动态。
- 支持全部动态、排除视频和纯文字筛选，可在当前列表里搜索作者、标题和正文。
- 支持手动给 UP 主分组并按分组筛选。
- 支持原地展开长动态和文章摘要，顶部与末尾都能收起全文。
- 在右侧抽屉阅读对应动态的纯文字评论，支持分页、重试和滚动位置恢复。
- 可开启空闲检查，切回页面时按间隔补查。读到一半有更新，等你点提示再回到顶部。
- 刷新成功、失败和新动态数量均有明确提示。
- 指定分组出现新动态时提供页内提醒，并可选择开启系统通知。
- 支持字号、行距和系统通知摘要设置。
- 支持配置导出、导入、合并、替换和撤销。

## 安装

### 从 Greasy Fork 安装

[点击进入 Greasy Fork 安装页](https://greasyfork.org/zh-CN/scripts/596150-bilibili-office-reader)，然后选择“安装此脚本”即可。

### 从 GitHub 安装

1. 安装 [Tampermonkey](https://www.tampermonkey.net/) 或兼容的用户脚本管理器。
2. [打开安装脚本](https://raw.githubusercontent.com/Hedwynnn/bilibili-office-reader/main/bilibili-office-reader.user.js)，也可以从 [GitHub Releases](https://github.com/Hedwynnn/bilibili-office-reader/releases/latest) 下载安装文件。
3. 在用户脚本管理器弹出的页面中确认安装。
4. 登录 B 站并访问 <https://t.bilibili.com/>。

从旧版本升级时，建议直接覆盖安装，不要先删除旧脚本，以免用户脚本管理器同时清除本地设置。

## 使用

- 想只看财经，先点作者右边的「分组」，输入“财经”保存。以后从左侧或作者旁的标签一键进入。窄窗口用顶部分组菜单。
- 搜索框只查已加载的内容，可以和分组、内容类型叠加。想往前翻，滚到列表底部点「加载更早动态」。
- 「展开全文」按需读取文章。短文已经全部显示时会提示「已是全文」。长文读到一半也可以点作者旁的「收起全文」。如果原文页只返回摘要，保留预览，可重试或打开原文。
- 「查看评论」打开右侧评论栏。再点同一按钮或按 Esc 关闭。评论与主列表各自滚动。
- 在「管理分组」中勾选提醒。系统通知及通知内的正文摘要默认关闭，可从右上角「设置」中开启。
- 点「原版」或按 Alt+B 切回原页面。再次按 Alt+B，或用脚本管理器菜单返回阅读器。

## 权限与隐私

| 权限 | 用途 |
| --- | --- |
| `GM_getValue` / `GM_setValue` | 在本地保存分组、筛选和阅读设置 |
| `GM_registerMenuCommand` | 切换阅读器、打开设置与备份 |
| `GM_notification` | 可选的系统通知 |
| `GM_xmlhttpRequest` | 在用户展开文章、读取评论时按需发出请求 |
| `@connect api.bilibili.com` | 定位动态对应的评论区，读取评论 |
| `@connect www.bilibili.com` | 读取选中文章的原文页，提取纯文字 |

升级到 1.3.0 时，脚本管理器可能会提示确认新增的 `www.bilibili.com` 权限。脚本不包含广告、统计、遥测或第三方追踪，不会要求你提供密码或 Cookie。搜索词、正文和评论不会写入配置备份。原版动态页仍在背后运行，隐藏图片并不保证原页面不下载资源。

## 兼容性与限制

- 当前目标页面为 `https://t.bilibili.com/*`。
- 主要面向桌面浏览器和 Tampermonkey；其他用户脚本管理器可能可用，但尚未全部验证。
- 功能依赖 B 站页面结构和接口，网站更新后可能需要适配。
- 评论区仅用于文字阅读，不提供发送、点赞或完整楼中楼交互。
- 登录失效、内容权限限制或 B 站风控可能导致动态或评论无法加载。

## 开发与验证

使用 Node.js 和 pnpm。首次开发安装依赖后，修改 [src](./src/) 中的源码，运行构建和验证命令。

```bash
pnpm install --frozen-lockfile
pnpm run build
pnpm run verify
```

构建无需联网，生成同内容的 `.user.js` 和 `.txt`。验证命令会检查产物同步、脚本语法，并用 jsdom 和模拟响应运行实际安装脚本。

直接用浏览器打开 [离线预览](./tests/preview.html) 的本地文件，可以体验文章、分组、搜索、评论和刷新。设置仅在该页内存中保存。发布前请用已登录的 B 站页面验证原生刷新、充电卡片、文章和评论，详见[发布检查清单](./docs/RELEASE_CHECKLIST.md)。

## 反馈与贡献

- Bug 与功能建议：[GitHub Issues](https://github.com/Hedwynnn/bilibili-office-reader/issues)
- 参与开发：[CONTRIBUTING.md](./CONTRIBUTING.md)
- 安全与隐私问题：[SECURITY.md](./SECURITY.md)
- 版本变化：[CHANGELOG.md](./CHANGELOG.md)

提交问题前请对截图和日志脱敏，切勿公开 Cookie、密码、访问令牌或完整请求头。

## 许可证

[MIT](./LICENSE) © 2026 Hedwynnn
