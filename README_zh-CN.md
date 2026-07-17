# 📱 安卓调试

> 在浏览器中通过 WebUSB 连接并管理 Android 设备——屏幕镜像（scrcpy）、文件浏览、APK 安装/导出/卸载、交互式 Shell、设备控制。  
> 基于 Vue 3 + Vite + WebUSB + WebCodecs，纯前端实现，无需安装桌面端软件、无需配置 ADB 环境。

<p align="center">
  <img src="https://img.shields.io/badge/Vue-3.x-42b883?logo=vuedotjs" alt="Vue" />
  <img src="https://img.shields.io/badge/Vite-5.x-646cff?logo=vite" alt="Vite" />
  <img src="https://img.shields.io/badge/TypeScript-5.x-3178c6?logo=typescript" alt="TS" />
  <img src="https://img.shields.io/badge/WebUSB-必需-4285f4?logo=googlechrome" alt="WebUSB" />
  <img src="https://img.shields.io/badge/WebCodecs-supported-00bcd4" alt="WebCodecs" />
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="License" />
</p>

<p align="center">
  <img src="./images/image.png" alt="安卓调试截图" width="800" />
</p>

> 🚀 **[在线体验 →](https://tools.lishiyuan.cn/)** &nbsp;|&nbsp; 📖 [English Docs](./README.md)

---

## ✨ 功能

### 屏幕镜像
- 完整的 scrcpy 屏幕镜像，基于 **WebCodecs H.264 解码**渲染——零安装，纯浏览器运行。
- **音频转发**——设备音频以 RAW PCM 格式捕获，通过浏览器的 AudioContext 实时播放。
- **触控注入**——鼠标点击 / 拖拽 / 滚轮 → Android 触控事件（点击、滑动、滚动），坐标映射自动处理 `object-fit: contain` 的 letterboxing 区域。
- **键盘转发**——在浏览器中打字直接输入到设备。已映射按键：Enter、Backspace、Delete、Tab、空格、方向键。修饰键组合（Ctrl+C、Alt+Tab）故意不拦截，留给浏览器。
- **旋转 / 截屏 / 全屏**——侧边控制栏一键操作。

### 文件管理
- **浏览**设备文件系统（`/sdcard/` 及以上），支持目录树导航。
- **上传**文件从电脑到设备的任意路径。
- **下载**文件从设备到电脑（基于 ADB sync 的流式读取）。
- 文件大小人性化显示（B / KB / MB / GB）。

### 应用管理
- **列出已安装应用**——可切换第三方应用或全部应用（含系统应用）。
- **导出 APK**——从设备提取 APK 文件并下载到本地。
- **安装 APK**——选择本地 `.apk` 文件，推送到设备并通过 `pm install` 安装。
- **卸载**——带确认弹窗，确认后卸载任意应用。
- **包名过滤**——快速搜索定位目标应用。

### 高级操作
- **关机 / 重启 / 进入恢复模式**——一键设备电源操作（均带确认弹窗）。
- **交互式 Shell**——在设备上执行任意 shell 命令，输出持久化显示在面板中。首次执行前两次确认以防止误操作。
- **安装 APK**——高级面板也可触发安装。

### 设备概览
- 连接状态实时面板：**型号、品牌、序列号、Android 版本、电量、存储空间用量**。
- 连接成功时通过 `getprop` + `dumpsys battery` + `df` 自动采集刷新。

### 帮助文档
- 内置多语言帮助页，涵盖：手机端设置步骤、鼠标操作说明、键盘映射说明、侧边按钮说明、文件/应用/Shell 功能说明。

### 多语言与 UI
- **中文 / English** 双语实时切换。
- **深色 / 浅色**主题切换。
- 响应式布局——窄视口下右侧面板折行至底部。
- 全屏屏幕镜像模式。

---

## 🏗 技术架构

```
┌─────────────────────────────────────────────────┐
│                 WebAdbView.vue                  │
│  (755 行 — UI 标签页、输入处理、                 │
│   文件/应用/Shell 逻辑)                           │
├─────────────────────────────────────────────────┤
│ 📺 屏幕镜像                  │ 🔐 ADB 传输层      │
│ WebCodecsVideoDecoder +    │ WebUSB →           │
│ InsertableStreamVideoFrame │ AdbDaemonTransport │
│ Renderer → <video> 元素    │ → 凭证认证          │
├─────────────────────────────────────────────────┤
│ 📁 文件同步                 │ 📦 应用与 Shell     │
│ adb.sync() → readdir/     │ PackageManager     │
│ read/write                 │ AdbShellProtocol   │
├─────────────────────────────────────────────────┤
│ 🔔 UI 工具                  │ 🌐 平台 API         │
│ Toast (玻璃拟态通知)        │ WebUSB API         │
│ Confirm (弹窗确认)          │ WebCodecs API      │
│                            │ AudioContext       │
└─────────────────────────────────────────────────┘
```

---

## 🚀 快速开始

```bash
git clone <repo-url> web-adb
cd web-adb
npm install
npm run dev
```

在 **Chrome 或 Edge** 浏览器中打开 `http://localhost:5173`（Firefox 和 Safari 不支持 WebUSB）。

### 运行环境

| 依赖 | 说明 |
|---|---|
| Node.js 18+ | 构建工具链 |
| **Chrome / Edge** (桌面版) | WebUSB 仅在 Chromium 内核浏览器中可用 |
| Android 设备（已开启 USB 调试） | 目标设备 |
| USB 数据线 | 物理连接 |

### 生产构建

```bash
npm run build      # 类型检查 + Vite 构建
npm run preview    # 本地预览 dist/
```

> ⚠️ **生产环境必须使用 HTTPS 才能使用 WebUSB。** `navigator.usb` API 仅在[安全上下文](https://developer.mozilla.org/zh-CN/docs/Web/Security/Secure_Contexts)中可用。请部署到支持 HTTPS 的平台，或开发时使用 `localhost`。

---

## 📱 使用指南

### 第一步：手机端设置

1. 前往**设置 → 关于手机**。
2. 连续点击 **「版本号」** 7 次，直到提示「你已处于开发者模式」。
3. 返回**设置 → 开发者选项**。
4. 开启 **「USB 调试」**。
5. 用 USB 数据线连接手机和电脑。
6. 手机上弹出提示 **「是否允许 USB 调试？」**——点击**允许**（可勾选「始终允许」省去后续繁琐确认）。

### 第二步：浏览器连接

1. 在 Chrome 或 Edge 中打开 Web ADB。
2. 点击右侧面板的 **「连接设备」** 按钮。
3. 浏览器弹出 USB 设备选择对话框，选中你的手机，点击 **连接**。
4. 首次使用浏览器会请求 USB 设备访问权限——点击授予。

### 第三步：开始使用

| 标签页 | 可以做什么 |
|---|---|
| **屏幕** | 点击 **「镜像」** 启动屏幕镜像。用鼠标直接操作手机。侧边按钮：旋转/截屏/全屏/音量/电源/Home/最近任务/返回。 |
| **文件** | 浏览目录，上传 / 下载文件。 |
| **应用** | 列出已安装应用，导出 APK，安装 / 卸载。 |
| **Shell**（高级面板内） | 输入命令 → 两次确认 → 执行。 |

### 键盘映射（屏幕标签页激活 + 镜像运行中）

| 按键 | 设备动作 |
|---|---|
| 字母、数字、符号 | 文字输入到设备 |
| Enter | 回车键 |
| Backspace | 后退删除 |
| Delete | 前向删除 |
| Tab | Tab 键 |
| 空格 | 空格键 |
| 方向键（↑↓←→） | 方向导航 |
| Ctrl / Alt / Win + … | **不拦截**——留给浏览器 |
| 在输入框内打字 | **不拦截**——确保 Shell / 搜索栏正常使用 |

---

## 📦 内置资源

| 文件 | 大小 | 说明 | 来源许可 |
|---|---|---|---|
| `public/server/scrcpy-server-v3.3.3` | ~90 KB | scrcpy 服务端 JAR，运行时推送到设备 `/data/local/tmp/` | [Apache-2.0](https://github.com/Genymobile/scrcpy) |

启动镜像时，服务端 JAR 从本地 `public/server/` 目录加载，通过 ADB 推送到设备。如需升级，可从 [scrcpy releases](https://github.com/Genymobile/scrcpy/releases) 下载替换。

---

## 🧪 开发指南

```bash
npm run dev         # 启动 Vite 开发服务器（热更新）
npm run type-check  # 仅运行 TypeScript 类型检查
npm run build       # 类型检查 + 生产构建
npm run preview     # 本地预览生产构建产物
```

### 目录结构

```
src/
├── views/WebAdbView.vue         # 主 ADB 组件（组合式 API）
├── components/
│   └── Btn.vue                  # 玻璃拟态按钮
├── util/
│   ├── adb.ts                   # AdbManager 单例（连接、scrcpy、文件同步、应用、Shell）
│   ├── toast.ts                  # Toast 通知（玻璃拟态样式、自动消失）
│   └── confirm.ts               # 确认弹窗（Promise 返回、Modal 样式）
├── locales/
│   ├── zh-CN.ts                  # 中文本地化（webAdb.* + common.* + routes.* + app.*）
│   └── en.ts                    # 英文本地化
├── assets/
│   ├── tailwind.css              # Tailwind + toast.css + confirm.css + 玻璃拟态工具类
│   ├── toast.css                # Toast 通知样式（玻璃拟态 + 类型色）
│   ├── confirm.css              # Confirm 弹窗样式
│   └── adb.png                  # Logo（独立版未使用，保留参考）
├── App.vue                      # 根组件：渐变背景 + WebAdbView + 浮动按钮
├── main.ts                      # 入口：Vue app + i18n（无 router、无 Pinia、无埋点）
└── i18n.ts                      # vue-i18n 配置（zh-CN / en）
```

---

## ⚠️ 安全与隐私

- **所有数据在本地流转。** 屏幕帧、文件传输、Shell 命令——一切都在你的浏览器与你的设备之间通过 USB 线直连。不会向任何远程服务器发送数据。
- **Shell 执行需两次确认。** 首次在当前会话执行 shell 命令前，需连续两次确认。这是为防止误操作设置的刻意保护。
- **电源操作需确认。** 关机、重启、进入恢复模式均需弹窗确认。
- **无埋点。** 本项目不包含任何数据统计、埋点追踪或错误上报。你的操作只停留在你的浏览器中。
- **浏览器安全上下文。** WebUSB 要求[安全上下文](https://developer.mozilla.org/zh-CN/docs/Web/Security/Secure_Contexts)（HTTPS 或 localhost）。这由浏览器强制执行，不由本应用控制。

---

## ❓ 常见问题

**Q: 浏览器提示不支持 WebUSB？**  
A: WebUSB 仅 **Chromium 内核的桌面浏览器**支持：Chrome、Edge、Opera、Brave。Firefox 和 Safari 不支持且暂无支持计划。所有移动端浏览器均不支持。

**Q: 设备没有出现在连接列表中？**  
A: 请逐一检查：
1. 手机已开启 USB 调试（开发者选项 → USB 调试）。
2. 使用的是**数据线**而非仅充电线（某些充电线没有数据线路）。
3. 手机已解锁且在 USB 调试弹窗中点过「允许」。
4. 换一个 USB 接口试试（USB 2.0 口有时比 USB 3.0 口更稳定）。
5. Linux 系统可能需要配置 udev 规则。

**Q: 屏幕镜像卡顿 / 帧率低？**  
A: 性能取决于设备的编码速度和 USB 带宽。可尝试：
- 调低 scrcpy 码率（修改 `src/util/adb.ts` 中 `AdbScrcpyOptionsLatest` 的配置）。
- 使用 USB 3.0 接口和数据线。

**Q: 可以无线连接吗（ADB over TCP/IP）？**  
A: 暂不支持。当前版本仅支持 **USB 有线连接**（WebUSB 通道）。无线 ADB 是未来可能的增强方向。

**Q: 我的数据安全吗？**  
A: 安全。详见[安全与隐私](#-安全与隐私)。一切操作在本地完成——没有后端服务器、没有第三方网络请求。

---

## 🙏 致谢

本项目基于 [@yume-chan](https://github.com/yume-chan) 开发的 [ya-webadb](https://github.com/yume-chan/ya-webadb)（Yet Another Web ADB）生态构建：

| 包 | 用途 |
|---|---|
| [@yume-chan/adb](https://github.com/yume-chan/ya-webadb) | TypeScript ADB 协议实现 |
| [@yume-chan/adb-daemon-webusb](https://github.com/yume-chan/ya-webadb) | WebUSB 传输层 |
| [@yume-chan/adb-credential-web](https://github.com/yume-chan/ya-webadb) | RSA 凭证管理 |
| [@yume-chan/adb-scrcpy](https://github.com/yume-chan/ya-webadb) | scrcpy 协议客户端 |
| [@yume-chan/scrcpy-decoder-webcodecs](https://github.com/yume-chan/ya-webadb) | WebCodecs H.264 解码器 |
| [@yume-chan/android-bin](https://github.com/yume-chan/ya-webadb) | Android 二进制工具封装（PackageManager 等） |
| [scrcpy](https://github.com/Genymobile/scrcpy) | Genymobile 的 Android 屏幕镜像原版工具 |
| [Vue 3](https://vuejs.org/) + [Vite](https://vitejs.dev/) | 前端框架与构建工具 |
| [Tailwind CSS](https://tailwindcss.com/) | 原子化 CSS |
| [Font Awesome](https://fontawesome.com/) | 图标库 |
| [vue-i18n](https://vue-i18n.intlify.dev/) | 国际化 |

---

## 📄 协议

本项目使用 [MIT](./LICENSE) 协议开源。

内置的 scrcpy server JAR 使用 [Apache-2.0](https://github.com/Genymobile/scrcpy/blob/master/LICENSE) 协议分发。
