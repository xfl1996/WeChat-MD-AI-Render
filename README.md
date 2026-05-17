# WeChat Markdown AI 渲染助手

一个 Edge/Chrome 浏览器扩展，为 [md.openwrite.cn](https://md.openwrite.cn/) 注入 AI 能力，一键将 Markdown 原文格式化为规范美观的样式。

## 功能

- ✨ **AI 渲染** — 一键读取编辑器内容，调用 AI API 进行格式化
- 📡 **流式输出** — 实时浮窗显示渲染进度，不用干等
- ↩️ **撤销 / ↪️ 还原** — AI 渲染不满意？一键撤销回原文，还能再还原回来
- ⚙️ **灵活配置** — 自定义 API 地址、密钥、模型、提示词
- 🔍 **模型拉取** — 支持通过 `/v1/models` 接口自动获取模型列表
- 📦 **零依赖** — 纯原生扩展，不需要 Tampermonkey 等第三方工具

## 安装

1. 下载并解压本压缩包
2. 打开 Edge，地址栏输入 `edge://extensions/` 回车
3. 右上角打开 **「开发人员模式」**
4. 点击 **「加载解压缩的扩展」**，选择解压后的文件夹
5. 打开 https://md.openwrite.cn/ ，页面顶部会出现「✨ AI 渲染」和「⚙️ 设置」按钮

> Chrome 用户同理：`chrome://extensions/` → 开发人员模式 → 加载已解压的扩展程序

## 使用

### 1. 首次配置

1. 点击页面上的 **「⚙️ 设置」** 按钮
2. 填写：
   - **AI API URL**：你的 API 地址（如 `https://api.openai.com/v1`，结尾不要加 `/chat/completions`）
   - **API Key**：你的密钥（可选，有些本地模型不需要）
   - **模型**：手动输入，或点击「🔄 拉取模型」自动获取
3. 渲染提示词可按需修改，内置了通用的 Markdown 格式化提示词
4. 点 **「保存设置」**

### 2. AI 渲染

1. 在左侧编辑器中输入 Markdown 原文
2. 点击 **「✨ AI 渲染」**
3. 右下角弹出浮窗，实时显示渲染进度
4. 完成后自动写入编辑器，右侧预览区自动刷新
5. 浮窗支持最小化（`─`）和关闭（`✕`）

### 3. 撤销 / 还原

- AI 渲染完成后，**「↩️ 撤销」** 按钮自动激活
- 点击 **「↩️ 撤销」** 可恢复到 AI 渲染前的原始内容
- 撤销后 **「↪️ 还原」** 按钮激活，可重新应用 AI 渲染结果
- 两个按钮互相切换，随意后悔

## API 兼容性

支持所有 OpenAI 兼容格式的 API，包括但不限于：

| 服务 | API URL |
|------|---------|
| OpenAI | `https://api.openai.com/v1` |
| 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` |
| 智谱 AI | `https://open.bigmodel.cn/api/paas/v4` |
| 本地 Ollama | `http://localhost:11434/v1` |
| Moonshot | `https://api.moonshot.cn/v1` |
| DeepSeek | `https://api.deepseek.com/v1` |

## 隐私

- 所有配置（API URL、密钥、模型等）存储在浏览器 `localStorage` 中，**不会上传到任何服务器**
- 代码中**没有硬编码任何密钥**
- 你的 Markdown 内容仅发送到你配置的 AI API，不经过第三方

## 文件说明

```
├── manifest.json   # 扩展配置（权限、注入规则）
├── background.js   # Service Worker，处理编辑器读写
├── content.js      # 内容脚本，UI 注入 + AI 渲染逻辑
├── popup.html      # 设置页面
├── popup.js        # 设置页面逻辑
└── README.md       # 本文件
```

## 故障排除

| 问题 | 解决方案 |
|------|----------|
| 看不到按钮 | 刷新页面，或检查扩展是否已启用 |
| 点渲染没反应 | 打开 `edge://extensions/` → 检查扩展是否有错误提示 |
| 写入失败 | 刷新页面重试，确保页面完全加载 |
| API 报错 | 检查 API URL 和密钥是否正确，模型名称是否匹配 |
| 卡顿/崩溃 | 内容过大时浮窗只显示最后 500 字，不会卡死 |

## License

MIT
