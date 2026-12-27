# 1.1.1 候选版检查记录

本次修复在编辑 API 地址时立即清空旧密钥、记住密钥选项和发送授权。切换服务时先填地址，再填密钥。此前保存到登录管理器的记录仍按原地址保留。清除输入框不会删除这些记录。

## 数据与权限

| 环节 | 观察与限制 |
| --- | --- |
| 设置 | 地址、模型、研究背景和授权状态写入 Zotero 偏好。研究背景不是加密字段。密钥仅留在会话内或按选择写入 Mozilla 登录管理器。 |
| 请求 | 远端仅 HTTPS，回环地址可用 HTTP。模型列表、连接测试及生成请求禁用重定向、浏览器凭据和缓存。用户指定服务仍会获得 Authorization 请求头。 |
| 文献 | PDF 文本、元数据、模板提示与确认后的背景可能交给服务商。长文分段会重复发送部分提示。插件无法保证服务商删除数据。 |
| 模板 | Better Notes 负责运行模板。只使用可信模板，预览模式无法保证第三方脚本无副作用。模型输出以文本插入；仍需防范错误引用及论文中的误导指令。 |
| 保存 | 模板变化会中止保存。确认后创建带标签的新子笔记，可能随 Zotero 同步。 |

对本仓库运行文件、测试和文档的检查未发现真实密钥、用户 PDF 或私有研究模板。测试使用虚构数据。检查不构成代码来源证明或完整安全审计。报告问题前请删除密钥、个人资料、文献原文和服务地址。密钥如有泄露，应先在服务商处撤销。

## 依赖与许可

- [Better Notes](https://github.com/windingwind/zotero-better-notes) 标示 AGPL-3.0。插件调用 Zotero.BetterNotes.api.template 的 getTemplateKeys、getTemplateText、runItemTemplate，用户另行安装。XPI 不打包 Better Notes、Awesome GPT 或 npm 依赖。没有发现 Awesome GPT 运行时依赖。接口调用本身不能解决全部许可问题。
- [Zotero](https://www.zotero.org/) 提供宿主、菜单、PDF 提取及笔记存储。项目独立维护，未获上述项目背书。
- 公开前建议采用 AGPL-3.0-only，核对作者对图标、模板样例与代码的授权，保留适用的第三方声明。此建议不授予许可。当前未附开源许可证。

## 回归与兼容性

Node 24、Python 3.13 下使用锁文件安装，四组模拟测试通过，npm audit 本次未报告已知漏洞。覆盖模板解析、文本转义、菜单、模型选择、地址切换、长文分段和保存。清单范围为 10.999 至 11.*。历史记录仅确认 1.0.1 在 Zotero 11.0 与 Better Notes 3.4.0-beta.2 上的核心流程，不能外推到本候选版。

正式发布前使用独立测试配置和公开样例文献，记录操作系统、宿主和两个插件的版本。

1. 分别在启用与禁用 Better Notes 时打开菜单，核对可用模板或相应提示。重启后确认菜单没有重复。
2. 使用本地测试服务切换两个地址，核验旧密钥不会发往新服务。测试拒绝授权、401、429、取消与重试。
3. 分别使用带文本层 PDF、纯扫描件和长文。核对不虚构图像、无文字时不以摘要替代全文。
4. 测试标题、引用块和空表格。修改模板后应阻止旧预览保存。连续点击保存仅创建一条子笔记。
5. 使用已配置正式更新地址的上一版测试升级，核对配置、历史笔记、版本号和更新请求。以上真实环境项目均待验证。

## 构建和发布

1. 同步修改 addon/manifest.json、package.json 和 package-lock.json 根版本。运行 npm ci --ignore-scripts、npm test、python build.py 和 python tests/package_test.py。
2. 私有测试使用项目根目录的 XPI，保留无效占位更新域名。python release.py 仅生成 dist 下的正式 XPI 和 updates.json，按 [Zotero 规范](https://www.zotero.org/support/dev/zotero_7_for_developers#update_manifests) 保留插件 ID、版本范围及 SHA-256；正式包检查更新时会联系 GitHub。
3. 完成许可和实机检查、合并并另行确认公开后，在干净的 main 上用已登录的 GitHub CLI 运行 python release.py --draft。它会重新测试并创建草稿，私有仓库会被拒绝。脚本不会修改可见性或发布草稿。
4. 检查草稿附件、版本说明、源代码和许可证。正式发布并标记为 Latest 后验证 releases/latest/download/updates.json 及其中的版本化 XPI 可匿名下载，校验哈希。勿将无清单的版本标记为 Latest。占位地址版须手动安装一次正式包。回退时保留旧附件，以更高版本号发布修复。
