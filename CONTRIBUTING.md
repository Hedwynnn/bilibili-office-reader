# 参与贡献

感谢你愿意帮助改进 Bilibili Office Reader。

## 提交问题

请先搜索现有 Issue，避免重复提交。Bug 报告尽量包含：

- 脚本版本；
- 浏览器及版本；
- Tampermonkey 或 Violentmonkey 版本；
- 可重复的操作步骤；
- 预期结果与实际结果；
- 脱敏后的控制台错误或截图。

请勿提交 Cookie、密码、访问令牌或包含个人动态内容的未打码截图。

## 提交代码

1. Fork 仓库并从 `main` 创建短期分支。
2. 保持修改聚焦，不顺带重构无关代码。
3. 若修改可测试逻辑，请补充或更新测试。
4. 修改 `src/` 后运行 `pnpm run build` 同步两份安装文件，再运行 `pnpm run verify`。也可以用对应的 npm 命令。
5. 在 Pull Request 中说明原因、行为变化和验证方式。

功能建议可以先开 Issue 讨论。项目以低干扰文字阅读为核心，不保证接受所有扩展功能。

## 结构

- `src/source.js` 识别原页面卡片、归属关系和可读内容。`src/timeline.js` 负责检查、加载旧动态和保留当前列表。
- `src/content.js` 管理文章请求和展开状态。`src/comments.js` 负责评论区定位、分页和取消。
- `src/settings.js` 处理旧版数据和备份。`src/dialogs.js` 管理设置和分组对话框。
- `src/view.js`、`src/reader.css` 和 `src/reader.js` 负责布局、列表更新和操作。`src/main.js` 管理脚本入口与停用清理。
- `scripts/build.cjs` 从 `package.json` 读取版本，按固定顺序将源码放入同一个闭包，生成可读的 `.user.js` 和 `.txt`。直接编辑安装文件的改动会在下次构建时丢失。

界面可用 `tests/preview.html` 离线调试。测试请用虚构内容，覆盖原站慢响应、切换动态和缺少权限等状态。
