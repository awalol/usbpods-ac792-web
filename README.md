# USBPods AC7925BE Web Configurator

基于 **Google Material Design 3** 设计规范重构的 USBPods AC7925BE 网页配置工具，使用 `pnpm` + React 19 + TypeScript + Vite 构建，通过 WebHID / WebUSB 直接与 AC7925BE 固件通信。

## 设计规范

- **动态色彩系统**：使用 Google 官方 `@material/material-color-utilities` (`Hct` + `SchemeTonalSpot`) 动态生成完整 M3 色阶与 5 级 Surface Container 层次，支持浅色 / 深色 / 跟随系统及多套配色种子。
- **字体与图标**：内置离线可用的 Roboto、Roboto Mono 与 Material Symbols Rounded，无需外网即可在 `localhost` 完整呈现。
- **自适应布局**：遵循 M3 Window Size Classes 规范，宽屏采用左侧 Navigation Rail，窄屏自动切换为底部 Navigation Bar。

## 开发与构建

```bash
pnpm install
pnpm dev      # 默认监听 http://127.0.0.1:8765
pnpm build    # 类型检查并构建静态产物到 dist/
pnpm preview  # 预览 dist/
pnpm test     # 运行 Vitest 单元测试
```

## 固件协议

根目录的 `protocol.mjs` 为固件报告解析与 WebHID / WebUSB 传输层的单一真实来源，同时被主仓库的 `sdk/apps/USBPods/tools/test_web.mjs` 直接导入验证。
