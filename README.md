# AI Reading Notes for Better Notes

本项目采用 [AGPL-3.0-only](LICENSE)，仅限第 3 版。

[English](README.en.md) · [测试、许可与发布说明](RELEASE.md)

一个专注于文献阅读笔记的 Zotero 插件。它不维护另一套模板，不同步到 Obsidian，也不会修改原来的 Better Notes 模板。

## 使用前请读

**请把 AI 笔记当作阅读线索。理解和引用论文时，请以原文为准。**

本插件负责提取 PDF 文本、组织模板中的问题，并将结果填入笔记。自动填写的摘要、分析和评价均由你选择的 AI 模型生成。内容质量取决于模型能力，也会受到文本提取完整性、模板提示和上下文长度的影响。插件不会逐条验证模型的回答。

即使表述流畅、引用具体，AI 也可能遗漏研究条件、误读数据，或把推断写成作者的结论。尤其要注意，当前版本只能读取可提取的文字和图注，无法直接解读图像。**涉及关键论点、实验方法、数据、图表或引文时，请回到原文相应位置，亲自阅读、核对并作出判断。**

## 支持的功能 / Features

- 在 Zotero 文献条目或其 PDF 附件上右键选择 **AI 生成阅读笔记…**。
- 每次重新读取 Better Notes 中当前的 `[Item]` 模板，通过其接口渲染文献标题、元数据等内容。
- 动态识别小节标题、提示引用块、空行、冒号字段、编号及部分带标签的空表格单元格。生成前可勾选填充字段。
- 从 Zotero 本地选中 PDF 提取完整**文本层**；通常直接生成（一次 Chat Completions 请求），超出全局直读上限才分段收集事实，再综合生成笔记。不会仅用摘要冒充全文。
- 全局配置 OpenAI-compatible Chat Completions 服务、地址、API Key、模型、语言、全文直读上限和研究背景；支持从服务端获取模型列表，必要时手动输入。
- API 只返回字段内容；本地负责填入模板，不允许模型重写原始 HTML。预览可编辑后保存为新子笔记，添加 `AI 阅读笔记` 标签。
- Active Recall 小节默认留给个人回忆，可按需勾选由 AI 起草。
- 每个生成或编辑的内容字段采用真正的无序列表（Zotero 项目符号及悬挂缩进），不改变模板标题、原始提示和元数据。AI 来源说明置于 Meta Data 之后。模板名称在窗口内直接单选，无需弹出下拉菜单。

## 安装 / Install

1. 确认已安装并启用 Better Notes，且已有 `[Item]` 模板可正常生成。
2. 从 [GitHub Releases](https://github.com/LucienL7/zotero-ai-reading-notes/releases) 下载正式版的 `.xpi` 文件，或使用维护者提供的测试包。
3. Zotero → 工具 (Tools) → 插件 (Plugins) → 齿轮 → Install Plugin From File… → 选中 XPI 文件。必要时重启 Zotero。

## 首次配置与使用

1. 工具 → AI 阅读笔记设置…，填入 API 地址、密钥（如需要），点击选择模型获取服务提供的列表或手动输入模型 ID。阅读数据发送说明并勾选同意，保存设置，然后测试连接。升级旧版仅需首次确认保存一次；更换 API 地址或模型需重新确认。
2. 右键文献 → AI 生成阅读笔记…；选择本篇 PDF 和模板；有研究背景时勾选确认使用该背景。识别字段或直接生成，不再逐篇弹出网络确认。审核并编辑草稿后，点击保存。

### API 配置

使用兼容 `POST /chat/completions` 的 API。地址可填服务商给出的基础 URL（如 `https://api.openai.com/v1`），也可填完整请求地址（如 `https://api.openai.com/v1/chat/completions`）。本地服务例如 `http://localhost:11434/v1`，模型名以实际安装为准。其他服务必须支持 OpenAI-compatible Chat Completions，而非其原生接口。模型列表通过同一 API 服务的 `GET /models` 读取（通常为 `/v1/models`；官方 DeepSeek 地址使用 `/models`）。若服务不提供列表，点击手动输入。API 用量可能由模型服务商计费；不包含模型订阅或配额。

密钥默认仅存在本次 Zotero 会话内。可选择用 Zotero 所使用的 Mozilla 登录管理器保存，不会放入明文偏好。更换 API 地址会重新读取该地址的密钥。清除按钮删除当前地址的已存密钥。

## 速度与 API 用量

- 默认全文直读上限 70,000 字符（旧版默认 22,000 字符自动迁移，可在全局设置修改）。提供模型上下文信息的服务会用于保守限制分段长度。直接生成保留全文，不压缩或删去证据。
- 超长文档仍采用分段证据汇总，每次最多并行 2 段；不会无限重试。模板中完全相同的提示通过引用去重，语义不变。服务返回 token 用量时，显示合计输入/输出 token、请求次数与耗时；模型思考时长、输出长度和服务负载仍影响最终费用与耗时。低上下文模型遇到 400 时可调低直读上限。
- 仍按模板提示输出完整信息，不自动替换成更便宜的模型，也不默认缩短重要内容。

## 关于动态模板

每次生成都会重新调用 Better Notes 的模板 API，而不是复制某一份模板源码。当前最擅长识别 h2/h3/h4/h5 标题、blockquote 提示、空段落及短冒号字段；可在 Better Notes 修改这些小节和提示，无需重装插件。对采用复杂脚本、非标准结构、引用其他笔记图片、自动刷新的模板，当前版本没有全面支持。若模板在生成后又被修改，保存会停止，须重新生成以避免错位。

建议保留标题和说明提示，给需要填写的位置设置空段落或明确的字段标签。模板有既有内容但无可靠空位时会跳过。已存笔记不会被重新生成覆盖，本插件不会调用 Better Notes 的自动刷新。

## Privacy & limits

- 在全局设置明确同意后，点击生成才发送当前文献提取文本、选定模板字段说明、标题/DOI/摘要及当次勾选的研究背景给用户设置的 API。模型列表请求只向该服务发送身份凭据；测试仅发送测试消息。更换 API 地址或模型需重新确认。
- 远程 API 可能保留输入；本地模型可避免将论文发给远程服务。不要在未获得相应授权时发送不能外传的论文或手稿。Zotero 自身同步按用户设置工作。
- 只读取 PDF 文本层和可提取的图注/表格文字，不分析图片视觉信息，不自带 OCR。扫描 PDF 需 OCR。分段摘要可能遗漏信息；核对原文尤其是数值、图表、引用、推断和研究连接。
- 不修改原模板、现有文献、手写笔记或其他插件。新的 AI 笔记只在用户点击保存时创建。
- 网络调用只支持 HTTPS 或 localhost HTTP，不跟随重定向。模型返回内容仅作为文本写入。
- 无遥测、无收费功能。Zotero 安装清单需要 HTTPS 更新地址；测试版使用保留的 .invalid 域名占位，不提供自动更新。正式构建由 release.py 写入 GitHub 更新地址，旧版需手动升级一次。

## Development

Source layout: `addon/` is the runtime extension, `tests/` is generic test data and mocked UI. Runtime uses no npm dependencies. The source package includes neither personal templates nor credentials, PDF files, notes or research data.

```sh
npm ci --ignore-scripts
npm test
python build.py
```

The tests use Node.js and jsdom, mock the Zotero/Better Notes APIs, model discovery and the model replies; they do not send external requests. `build.py` generates the XPI in the project directory. For real compatibility testing use a separate Zotero test profile before installing into a production library.

## Sources / 参考

- [Zotero plugin development](https://www.zotero.org/support/dev/client_coding/plugin_development)
- [Zotero 11 for Developers](https://www.zotero.org/support/dev/zotero_11_for_developers)
- [DeepSeek model discovery](https://api-docs.deepseek.com/zh-cn/api/list-models/)
- [Zotero 8 MenuManager](https://www.zotero.org/support/dev/zotero_8_for_developers#custom_menu_items)
- [Better Notes v3.4.0-beta.2 template API](https://github.com/windingwind/zotero-better-notes/blob/v3.4.0-beta.2/src/modules/template/api.ts)

This is an independent add-on, not affiliated with Zotero, Better Notes or any AI vendor.
