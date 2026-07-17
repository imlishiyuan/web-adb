# 📱 Web ADB

> Android device management directly in your browser — screen mirroring (scrcpy), file browser, APK install/export/uninstall, interactive shell, and device controls.  
> Built with Vue 3 + Vite + WebUSB + WebCodecs. 100% client-side — no desktop app, no backend, no ADB binary installation required.

<p align="center">
  <img src="https://img.shields.io/badge/Vue-3.x-42b883?logo=vuedotjs" alt="Vue" />
  <img src="https://img.shields.io/badge/Vite-5.x-646cff?logo=vite" alt="Vite" />
  <img src="https://img.shields.io/badge/TypeScript-5.x-3178c6?logo=typescript" alt="TS" />
  <img src="https://img.shields.io/badge/WebUSB-required-4285f4?logo=googlechrome" alt="WebUSB" />
  <img src="https://img.shields.io/badge/WebCodecs-supported-00bcd4" alt="WebCodecs" />
  <img src="https://img.shields.io/badge/license-MIT-blue" alt="License" />
</p>

<p align="center">
  <img src="./images/image.png" alt="Web ADB Screenshot" width="800" />
</p>

> 🚀 **[Try it online →](https://tools.lishiyuan.cn/)** &nbsp;|&nbsp; 📖 [中文文档](./README_zh-CN.md)

---

## ✨ Features

### Screen Mirroring
- Full scrcpy-based screen mirroring via **WebCodecs H.264 decoding** — zero-install, runs in the browser.
- **Audio forwarding** — device audio is captured as RAW PCM and played through the browser's AudioContext in real time.
- **Touch injection** — mouse clicks/drags/wheel → Android touch events (tap, swipe, scroll), with accurate coordinate mapping that accounts for `object-fit: contain` letterboxing.
- **Keyboard forwarding** — text typed in the browser is injected directly into the device. Mapped keys: Enter, Backspace, Delete, Tab, Space, Arrow keys. Modifier combos (Ctrl+C, Alt+Tab) are intentionally not intercepted.
- **Rotate, screenshot, fullscreen** — one-click buttons on the side panel.

### File Management
- **Browse** device filesystem (`/sdcard/` and beyond) with directory tree navigation.
- **Upload** files from your computer to any device path.
- **Download** files from device to your computer (streaming read via ADB sync).
- File size display in human-readable format (B / KB / MB / GB).

### App Management
- **List installed packages** — toggle between third-party only or all apps (including system).
- **Export APK** — pulls the APK from device storage and downloads it.
- **Install APK** — select a local `.apk` file and push it to the device via `pm install`.
- **Uninstall** — remove any package with confirmation dialog.
- **Filter** by package name.

### Advanced Operations
- **Shutdown / Reboot / Recovery** — one-click device power actions (with confirmation).
- **Interactive Shell** — execute arbitrary shell commands on the device with persistent output buffer. Two-step confirmation before first execution to prevent accidental damage.
- **Install APK** from advanced panel as well.

### Device Overview
- Connected device info panel: **model, brand, serial number, Android version, battery level, storage usage**.
- Auto-refreshed on connection via `getprop` + `dumpsys battery` + `df`.

### Help & Documentation
- Built-in multilingual help tab covering: phone setup, mouse operations, keyboard mapping, side button descriptions, file/app/shell capabilities.

### Localization & UI
- **中文 / English** bilingual with real-time switching.
- **Dark / light** theme toggle.
- Responsive layout — side panel stacks below on narrow viewports.
- Fullscreen screen mirroring mode.

---

## 🏗 Architecture

```
┌─────────────────────────────────────────────────┐
│                 WebAdbView.vue                  │
│   (755 lines — UI tabs, input handling,         │
│    file/app/shell logic)                        │
├─────────────────────────────────────────────────┤
│  📺 Screen Mirroring          │  🔐 ADB Transport│
│  WebCodecsVideoDecoder +     │  WebUSB →        │
│  InsertableStreamVideoFrame  │  AdbDaemonTransport│
│  Renderer → <video> element  │  → credential auth│
├─────────────────────────────────────────────────┤
│  📁 File Sync                 │  📦 App & Shell  │
│  adb.sync() → readdir/       │  PackageManager  │
│  read/write                   │  AdbShellProtocol│
├─────────────────────────────────────────────────┤
│  🔔 UI Utilities              │  🌐 Platform     │
│  Toast (glass notification)   │  WebUSB API      │
│  Confirm (modal dialog)       │  WebCodecs API   │
│                               │  AudioContext    │
└─────────────────────────────────────────────────┘
```

---

## 🚀 Quick Start

```bash
git clone <repo-url> web-adb
cd web-adb
npm install
npm run dev
```

Open `http://localhost:5173` in **Chrome or Edge** (Firefox and Safari do not support WebUSB).

### Requirements

| Dependency | Why |
|---|---|
| Node.js 18+ | Build toolchain |
| **Chrome / Edge** (desktop) | WebUSB is only supported in Chromium-based browsers |
| Android device with USB debugging enabled | Target device |
| USB data cable | Physical connection |

### Production Build

```bash
npm run build      # type-check + Vite build
npm run preview    # local preview of dist/
```

> ⚠️ **HTTPS is required for WebUSB in production.** The `navigator.usb` API is only available in [secure contexts](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts). Deploy behind HTTPS, or use `localhost` for development.

---

## 📱 Usage Guide

### Step 1: Prepare Your Phone

1. Go to **Settings → About Phone**.
2. Tap **"Build Number"** 7 times until "You are now a developer" appears.
3. Go back to **Settings → Developer Options**.
4. Enable **"USB Debugging"**.
5. Connect your phone to your computer with a USB data cable.
6. On the phone, you'll see a dialog: **"Allow USB debugging?"** — tap **Allow** (check "Always allow" for convenience).

### Step 2: Connect in Browser

1. Open Web ADB in Chrome or Edge.
2. Click **"Connect Device"** in the right panel.
3. A browser dialog will appear listing available USB devices. Select your phone and click **Connect**.
4. If it's your first time, the browser may ask for permission to access the USB device — grant it.

### Step 3: Start Using

| Tab | What You Can Do |
|---|---|
| **Screen** | Click **Mirror** to start screen mirroring. Use mouse to interact with the device. Side buttons for rotate/screenshot/home/back/etc. |
| **Files** | Browse directories, upload/download files. |
| **Apps** | List apps, export APKs, install/uninstall. |
| **Shell** (in Advanced tab) | Type a command → confirm twice → run. |

### Keyboard Shortcuts (when screen tab is active)

| Key | Device Action |
|---|---|
| Letters, numbers, symbols | Text input to device |
| Enter | Enter key |
| Backspace | Delete backward |
| Delete | Delete forward |
| Tab | Tab |
| Space | Space |
| Arrow keys (↑↓←→) | D-pad |
| Ctrl/Alt/Win + … | **Not intercepted** — passes through to browser |
| Typing inside `<input>` / `<textarea>` | **Not intercepted** — so you can type in the shell/filter fields |

> Keyboard forwarding only works when the **Screen tab** is active and the scrcpy mirror is running.

---

## 📦 Bundled Asset

| File | Size | Description | Source License |
|---|---|---|---|
| `public/server/scrcpy-server-v3.3.3` | ~90 KB | scrcpy server JAR, pushed to `/data/local/tmp/` on the device | [Apache-2.0](https://github.com/Genymobile/scrcpy) |

The server JAR is loaded from the local `public/server/` directory and pushed to the device at mirror start time via ADB. You can replace it with a different version from the [scrcpy releases](https://github.com/Genymobile/scrcpy/releases) if needed.

---

## 🧪 Development

```bash
npm run dev         # Vite dev server with HMR
npm run type-check  # vue-tsc type checking only
npm run build       # type-check + production build
npm run preview     # serve dist/ locally
```

### Project Layout

```
src/
├── views/WebAdbView.vue         # Main ADB SFC (composition API)
├── components/
│   └── Btn.vue                  # Glass-morphism button
├── util/
│   ├── adb.ts                   # AdbManager singleton (connection, scrcpy, file sync, apps, shell)
│   ├── toast.ts                  # Toast notification (glass-style, auto-dismiss)
│   └── confirm.ts               # Confirm dialog (modal, Promise-based)
├── locales/
│   ├── zh-CN.ts                  # Chinese locale (webAdb.* + common.* + routes.* + app.*)
│   └── en.ts                    # English locale
├── assets/
│   ├── tailwind.css              # Tailwind + toast.css + confirm.css + glass utility classes
│   ├── toast.css                # Toast notification styles (glass + type colors)
│   └── confirm.css              # Confirm dialog styles (modal glass)
│   └── adb.png                  # Logo (unused in standalone, kept for reference)
├── App.vue                      # Root: background gradient + WebAdbView + floating controls
├── main.ts                      # Entry: Vue app + i18n (no router, no Pinia, no analytics)
└── i18n.ts                      # vue-i18n setup with zh-CN/en, locale detection
```

---

## ⚠️ Security & Privacy

- **All data is local.** Screen frames, file transfers, shell commands — everything flows directly between your browser and your device via the USB cable. No data is sent to any remote server, ever.
- **Shell confirmation.** Executing shell commands requires **two-step confirmation** before the first run in each session. This is a deliberate guardrail to prevent accidental command execution.
- **Power actions warn.** Shutdown, reboot, and recovery all show a confirmation dialog before proceeding.
- **No telemetry.** This project does not include any analytics, tracking, or error reporting. What happens in your browser stays in your browser.
- **Browser security context.** WebUSB requires a [secure context](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts) (HTTPS or localhost). This is enforced by the browser, not by this application.

---

## ❓ FAQ

**Q: "WebUSB not supported" — what browsers work?**  
A: Only **Chromium-based desktop browsers** support WebUSB: Chrome, Edge, Opera, Brave. Firefox and Safari do not and likely never will. Mobile browsers do not support WebUSB.

**Q: My device doesn't appear in the connection dialog?**  
A: Check the following:
1. USB debugging is enabled on the phone (Developer Options → USB Debugging).
2. You're using a **data cable** (some charge-only cables don't have data lines).
3. The phone is unlocked and you've tapped "Allow" on the USB debugging prompt.
4. Try a different USB port (USB 2.0 ports sometimes work better than USB 3.0).
5. On Linux, you may need to set up udev rules for your device.

**Q: Screen mirroring is laggy / low frame rate?**  
A: Performance depends on your device's encoding speed and the USB bandwidth. Try:
- Lowering the scrcpy bitrate (modify `AdbScrcpyOptionsLatest` in `src/util/adb.ts`).
- Using a USB 3.0 port and cable.

**Q: Can I connect wirelessly (ADB over TCP/IP)?**  
A: Not yet. This version only supports **USB** connections via WebUSB. Wireless ADB (TCP/IP) is a potential future enhancement.

**Q: Is my data safe?**  
A: Yes. See the [Security & Privacy](#-security--privacy) section above. Everything runs locally — no backend, no network calls to third parties.

---

## 🙏 Credits

Web ADB is built on the incredible [ya-webadb](https://github.com/yume-chan/ya-webadb) (Yet Another Web ADB) ecosystem by [@yume-chan](https://github.com/yume-chan):

| Package | Role |
|---|---|
| [@yume-chan/adb](https://github.com/yume-chan/ya-webadb) | ADB protocol implementation in TypeScript |
| [@yume-chan/adb-daemon-webusb](https://github.com/yume-chan/ya-webadb) | WebUSB transport for ADB |
| [@yume-chan/adb-credential-web](https://github.com/yume-chan/ya-webadb) | RSA credential management for Web ADB auth |
| [@yume-chan/adb-scrcpy](https://github.com/yume-chan/ya-webadb) | scrcpy protocol client |
| [@yume-chan/scrcpy-decoder-webcodecs](https://github.com/yume-chan/ya-webadb) | WebCodecs-based H.264 decoder for scrcpy |
| [@yume-chan/android-bin](https://github.com/yume-chan/ya-webadb) | Android binary wrappers (PackageManager, etc.) |
| [scrcpy](https://github.com/Genymobile/scrcpy) | The original Android screen mirroring tool by Genymobile |
| [Vue 3](https://vuejs.org/) + [Vite](https://vitejs.dev/) | Frontend framework & build tool |
| [Tailwind CSS](https://tailwindcss.com/) | Utility-first CSS |
| [Font Awesome](https://fontawesome.com/) | Icons |
| [vue-i18n](https://vue-i18n.intlify.dev/) | Internationalization |

---

## 📄 License

This project is licensed under [MIT](./LICENSE).

The bundled scrcpy server JAR is distributed under [Apache-2.0](https://github.com/Genymobile/scrcpy/blob/master/LICENSE).
