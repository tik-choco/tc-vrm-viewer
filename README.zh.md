# TC Avatar

[English](README.md) · [日本語](README.ja.md) · **简体中文**

一款快速、**注重隐私的浏览器端 VRM 虚拟形象查看器**。
你可以加载 `.vrm` 文件、查看元数据、实时调整表情，也可以导入通过 tc-storage 分享的模型。
所有渲染都由 three.js 在本地完成。本地 `.vrm` 文件和从 tc-storage 导出的数据包都在你的设备上打开，不会上传。
分享链接和实时房间则通过网络连接从他人那里接收模型。

使用 Preact · TypeScript · Vite · three.js / [@pixiv/three-vrm](https://github.com/pixiv/three-vrm) 构建。

## 功能亮点

- 🎭 **即时预览** — 拖放或选择 `.vrm` 文件，在带灯光和地面网格的场景中从不同角度查看模型。
- 🙂 **表情调节** — 通过滑块实时调节混合形状；若模型包含对应表情，还可一键应用预设（开心、生气、悲伤、放松、惊讶）。模型在空闲时会自动眨眼。
- 🎬 **动画播放** — 将 `.vrma` 动画拖到文件区域，或在 **动画** 标签页中加载，动画会自动在虚拟形象上播放。也可以试用内置的示例动画。
- 🗂️ **本地模型库** — 导入的模型保存在 IndexedDB 中，下次只需点击一下即可打开。
- 🌗 **浅色和深色主题** — 默认使用浅色主题，可一键切换。主题设置会保留到下次使用，也会应用到 3D 场景。
- 🔒 **注重隐私** — 模型解析和渲染都在浏览器中完成。
- 🤝 **兼容 tc-storage** — 可在设备上从 tc-storage 数据包导入 VRM 文件，也可通过 P2P 从分享链接和实时房间接收模型。

## 各导入方式是否需要联网

| 导入方式 | 操作位置 | 网络连接 |
| --- | --- | --- |
| 本地 `.vrm` / `.glb` 文件 | **Choose a file**，或拖到文件区域 | 不需要 — 在设备上读取 |
| 从 tc-storage 导出的数据包（`.json`） | **Choose a file**，或拖到文件区域 | 不需要 — 在设备上读取 |
| 本地 `.vrma` 动画 | **动画** 标签页，或拖到文件区域 | 不需要 — 在设备上读取 |
| 已保存在 **Library** 中的模型 | **Library** | 不需要 — 保存在浏览器中 |
| tc-storage 分享链接 | **存储** 标签页 | 需要 — 从其他节点下载模型 |
| 实时房间 | **实时房间** 标签页 | 需要 — 从房间中的发送者接收模型 |

查看器加载完成后，本地文件、导出的数据包和模型库在离线时仍可使用。分享链接和房间需要网络连接。

## 快速入门

```bash
npm install
npm run dev
```

运行后，在浏览器中打开终端显示的本地网址。在查看器中选择 **Try a sample avatar**，即可预览内置示例。要加载自己的模型，请将 `.vrm` 文件拖到文件区域，或选择 **Choose a file**。

[在本地打开示例头像](http://localhost:5173/?sample)。如果终端显示的网址使用其他端口，请在该网址后添加 `?sample`。已保存的模型会优先加载。

### 导入 tc-storage 数据包

1. 在左侧边栏点击 **Choose a file**，选择从 tc-storage 导出的、包含 VRM 或 GLB 模型的数据包（`.json`），也可以将数据包拖到 **Drop a model here**。
2. 在 **Library** 中选择导入的模型即可打开。

数据包在你的设备上读取，因此无需网络连接即可导入。

## 实时房间

1. 向通过 tc-storage 分享模型的人获取房间 ID。
2. 打开 **实时房间** 标签页，在 **Room ID** 中输入该 ID，然后点击 **Join (receive-only)**。
3. 对方在该房间分享模型后，在 **Library** 中选择该模型即可打开。

加入房间并连接发送者需要网络连接。

P2P 接收功能使用 npm 软件包 [`@tik-choco/mistlib`](https://www.npmjs.com/package/@tik-choco/mistlib)。
无需安装 Rust 工具链、单独构建或访问私有仓库。

如果模块加载失败（例如浏览器不受支持），仍可加载本地 VRM 文件、导入数据包、使用模型库、调整表情和切换主题。
实时房间和存储面板会显示设置提示。

## 脚本

```bash
npm run dev       # 启动开发服务器
npm test          # 检查类型并运行单元测试
npm run build     # 检查类型并将生产构建输出到 dist/
npm run preview   # 在本地预览生产构建
```

## 部署

向 `main` 推送会触发 GitHub Pages 工作流。
工作流使用 `VITE_BASE_PATH=/tc-vrm-viewer/` 构建应用，并将 `dist/` 发布到 Pages。
仓库的 Pages 发布来源应设为“GitHub Actions”。
`@tik-choco/mistlib` 从公开的 npm 注册表安装，因此 CI 无需访问私有仓库。

## 第三方许可证

- [three.js](https://github.com/mrdoob/three.js) — MIT License
- [@pixiv/three-vrm](https://github.com/pixiv/three-vrm) — MIT License
- [preact](https://github.com/preactjs/preact) — MIT License
- [lucide](https://github.com/lucide-icons/lucide) — ISC License

本仓库不包含示例 VRM 模型。使用 VRM 模型时须遵守各模型的许可证条款。
