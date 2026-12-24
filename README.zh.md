# TC Avatar

[English](README.md) · [日本語](README.ja.md) · **简体中文**

TC Avatar 是一款免费的浏览器端 VRM 虚拟形象查看器。[打开 TC Avatar](https://tik-choco.github.io/tc-vrm-viewer/)

## 支持的格式

| 格式 | 功能 |
| --- | --- |
| VRM 1.0 和 0.x（`.vrm`） | 打开虚拟形象，读取模型名称、作者和许可信息。 |
| VRM Animation（`.vrma`） | 在**动画**标签页加载 VRMA 1.0 文件，并在已打开的 VRM 1.0 或 0.x 虚拟形象上播放。测试覆盖人形骨骼的旋转和髋部（hips）的位移。 |

**动画**标签页也提供内置的示例动作。保存到**模型库**的模型可以在同一浏览器中再次打开。读取本地 VRM 和 VRMA 文件以及保存模型时，文件内容始终保留在设备上。模型库使用浏览器的 IndexedDB。

自动化测试使用测试代码生成的模型和动画数据，验证了文件加载、驱动骨骼的动画播放，以及通过 IndexedDB 的替代实现重新打开已保存的模型。

## 本地开发

```bash
npm install
npm run dev
```

在浏览器中打开开发服务器显示的本地网址。

```bash
npm test          # 检查类型并运行测试
npm run build     # 检查类型并生成生产构建
npm run preview   # 在本地预览生产构建
```

GitHub Pages 工作流会构建查看器并将其发布到 `/tc-vrm-viewer/`。

生产构建包含内容安全策略（CSP），只允许运行应用自身的脚本、WebAssembly 和 mistlib 的 Worker。`npm run dev` 不会应用该策略，因此新增脚本或 Worker 时，请用 `npm run build` 和 `npm run preview` 检查。

## 第三方许可证

- [three.js](https://github.com/mrdoob/three.js)、[@pixiv/three-vrm](https://github.com/pixiv/three-vrm) 和 [Preact](https://github.com/preactjs/preact) 使用 MIT License。
- [Lucide](https://github.com/lucide-icons/lucide) 使用 ISC License。

每个 VRM 模型均适用其自身的许可条款。
