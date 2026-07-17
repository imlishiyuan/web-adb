<script setup lang="ts">
import Btn from '@/components/Btn.vue'
import Toast from '@/util/toast'
import Confirm from '@/util/confirm'
import { adbManager } from '@/util/adb'
import { ref, computed, nextTick, watch, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

// ---- 连接状态 ----
const state = adbManager.state
const connecting = computed(() => state.connecting)
const connected = computed(() => state.connected)
const supported = computed(() => adbManager.supported)

async function connect() {
  try {
    await adbManager.connect()
    Toast.show({ message: t('common.connected'), type: 'success' })
    nextTick(() => { startScrcpy() })
  } catch (e: any) {
    Toast.show({ message: e.message || t('common.connectFailed'), type: 'error' })
  }
}

async function disconnect() {
  await adbManager.disconnect()
  scrcpyRunning.value = false
  document.removeEventListener('keydown', onKeyDown)
  if (screenContainer.value) screenContainer.value.innerHTML = ''
  Toast.show({ message: t('common.disconnected'), type: 'primary' })
}

// ---- 左侧 Tab ----
type LeftTab = 'screen' | 'files' | 'apps' | 'shell'
const leftTab = ref<LeftTab>('screen')
const leftTabs = computed(() => [
  { key: 'screen' as LeftTab, label: t('webAdb.screen') },
  { key: 'files' as LeftTab, label: t('webAdb.files') },
  { key: 'apps' as LeftTab, label: t('webAdb.apps') },
])

// ---- 右侧面板 ----
type RightTab = 'overview' | 'advanced' | 'help'
const rightTab = ref<RightTab>('overview')
const rightTabs = computed(() => [
  { key: 'overview' as RightTab, label: t('webAdb.overview') },
  { key: 'advanced' as RightTab, label: t('webAdb.advanced') },
  { key: 'help' as RightTab, label: t('webAdb.help') },
])

// ---- 屏幕镜像 ----
const screenContainer = ref<HTMLDivElement | null>(null)
const scrcpyRunning = ref(false)
const fullscreen = ref(false)

function toggleFullscreen() {
  if (!fullscreen.value) {
    document.documentElement.requestFullscreen?.()
      || (document.documentElement as any).webkitRequestFullscreen?.()
  } else {
    document.exitFullscreen?.()
      || (document as any).webkitExitFullscreen?.()
  }
}

function onFsChange() { fullscreen.value = !!document.fullscreenElement }
function onWebkitFsChange() { fullscreen.value = !!(document as any).webkitFullscreenElement }
document.addEventListener('fullscreenchange', onFsChange)
document.addEventListener('webkitfullscreenchange', onWebkitFsChange)

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeyDown)
  document.removeEventListener('fullscreenchange', onFsChange)
  document.removeEventListener('webkitfullscreenchange', onWebkitFsChange)
})

function rotateDevice() {
  scrcpyController?.rotateDevice()
}
let scrcpyController: any = null
let scrcpyWidth = 0
let scrcpyHeight = 0

async function startScrcpy() {
  if (!screenContainer.value || scrcpyRunning.value) return
  try {
    const { element, controller, videoStream } = await adbManager.startScrcpy()
    scrcpyController = controller
    if (videoStream) {
      scrcpyWidth = videoStream.width || 1080
      scrcpyHeight = videoStream.height || 2400
      videoStream.sizeChanged?.(({ width, height }: { width: number; height: number }) => {
        scrcpyWidth = width
        scrcpyHeight = height
      })
    }
    // 触控事件转发
    element.addEventListener('pointerdown', onPointerDown)
    element.addEventListener('pointermove', onPointerMove)
    element.addEventListener('pointerup', onPointerUp)
    element.addEventListener('wheel', onWheel, { passive: false })
    element.style.touchAction = 'none'
    document.addEventListener('keydown', onKeyDown)
    screenContainer.value!.appendChild(element)
    scrcpyRunning.value = true
  } catch (e: any) {
    console.error(e)
    Toast.show({ message: e.message || t('common.scrcpyStartFailed'), type: 'error' })
  }
}

function pointerToDevice(e: { clientX: number; clientY: number; currentTarget: EventTarget | null }): { x: number; y: number } {
  const el = (e as any).currentTarget as HTMLElement
  const rect = el.getBoundingClientRect()
  // 考虑 object-fit: contain 的 letterboxing
  const videoAspect = scrcpyWidth / scrcpyHeight
  const elAspect = rect.width / rect.height
  let drawW: number, drawH: number, offsetX: number, offsetY: number
  if (videoAspect > elAspect) {
    drawW = rect.width
    drawH = rect.width / videoAspect
    offsetX = 0
    offsetY = (rect.height - drawH) / 2
  } else {
    drawH = rect.height
    drawW = rect.height * videoAspect
    offsetX = (rect.width - drawW) / 2
    offsetY = 0
  }
  return {
    x: Math.round(((e.clientX - rect.left - offsetX) / drawW) * scrcpyWidth),
    y: Math.round(((e.clientY - rect.top - offsetY) / drawH) * scrcpyHeight),
  }
}

function onPointerDown(e: PointerEvent) {
  ;((e as any).currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  const { x, y } = pointerToDevice(e)
  scrcpyController?.injectTouch({
    action: 0,
    pointerId: BigInt(e.pointerId),
    pointerX: x, pointerY: y,
    videoWidth: scrcpyWidth, videoHeight: scrcpyHeight,
    pressure: e.pressure || 1,
    buttons: e.buttons,
  })
}

function onPointerMove(e: PointerEvent) {
  if (!((e as any).currentTarget as HTMLElement).hasPointerCapture?.((e as PointerEvent).pointerId)) return
  const { x, y } = pointerToDevice(e)
  scrcpyController?.injectTouch({
    action: 2,
    pointerId: BigInt(e.pointerId),
    pointerX: x, pointerY: y,
    videoWidth: scrcpyWidth, videoHeight: scrcpyHeight,
    pressure: e.pressure || 1,
    buttons: e.buttons,
  })
}

function onPointerUp(e: PointerEvent) {
  const { x, y } = pointerToDevice(e)
  scrcpyController?.injectTouch({
    action: 1,
    pointerId: BigInt(e.pointerId),
    pointerX: x, pointerY: y,
    videoWidth: scrcpyWidth, videoHeight: scrcpyHeight,
    pressure: 0,
    buttons: 0,
  })
}

function onWheel(e: WheelEvent) {
  e.preventDefault()
  const { x, y } = pointerToDevice(e)
  scrcpyController?.injectScroll?.({
    pointerX: x, pointerY: y,
    videoWidth: scrcpyWidth, videoHeight: scrcpyHeight,
    scrollX: Math.round(-e.deltaX * 10),
    scrollY: Math.round(-e.deltaY * 10),
  })
}

const KEY_MAP: Record<string, number> = {
  Enter: 66, Backspace: 67, Delete: 112, Escape: 4, Tab: 61, ' ': 62,
  ArrowUp: 19, ArrowDown: 20, ArrowLeft: 21, ArrowRight: 22,
  Home: 3, End: 123, PageUp: 92, PageDown: 93,
}

function onKeyDown(e: KeyboardEvent) {
  if (!scrcpyRunning.value || leftTab.value !== 'screen') return
  // 不拦截输入框内的键盘事件
  const tag = (e.target as HTMLElement)?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return
  // 不拦截含修饰键的组合键（Ctrl+C 等留给浏览器）
  if (e.ctrlKey || e.altKey || e.metaKey) return
  const code = KEY_MAP[e.key]
  if (code !== undefined) {
    e.preventDefault()
    sendKey(code)
  } else if (e.key.length === 1) {
    e.preventDefault()
    scrcpyController?.injectText(e.key)
  }
}

function sendKey(keyCode: number) {
  scrcpyController?.injectKeyCode({ action: 0, keyCode, repeat: 0, metaState: 0 })
  scrcpyController?.injectKeyCode({ action: 1, keyCode, repeat: 0, metaState: 0 })
}

function setScreenPower(on: boolean) {
  scrcpyController?.setScreenPowerMode(on ? 0 : 1)
}

// ---- 文件管理 ----
const filePath = ref('/sdcard/')
const fileEntries = ref<{ name: string; size: number; isDir: boolean }[]>([])
const filesLoading = ref(false)

async function loadFiles() {
  if (!connected.value) return
  filesLoading.value = true
  try {
    fileEntries.value = await adbManager.listFiles(filePath.value)
  } catch (e: any) {
    Toast.show({ message: e.message, type: 'error' })
  } finally {
    filesLoading.value = false
  }
}

function enterDir(name: string) {
  if (!filePath.value.endsWith('/')) filePath.value += '/'
  filePath.value += name
  loadFiles()
}

function goParent() {
  if (filePath.value === '/') return
  const parts = filePath.value.replace(/\/$/, '').split('/')
  parts.pop()
  filePath.value = parts.join('/') || '/'
  loadFiles()
}

async function readStreamToBlob(stream: any): Promise<Blob> {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
  }
  return new Blob(chunks as BlobPart[])
}

async function downloadFile(name: string) {
  try {
    const fullPath = filePath.value + (filePath.value.endsWith('/') ? '' : '/') + name
    const stream = await adbManager.downloadFile(fullPath)
    const blob = await readStreamToBlob(stream)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = name; a.click()
    URL.revokeObjectURL(url)
  } catch (e: any) {
    Toast.show({ message: e.message, type: 'error' })
  }
}

function uploadFile() {
  const input = document.createElement('input')
  input.type = 'file'
  input.onchange = async () => {
    const file = input.files?.[0]
    if (!file) return
    try {
      const fullPath = filePath.value + (filePath.value.endsWith('/') ? '' : '/') + file.name
      await adbManager.uploadFile(fullPath, file)
      Toast.show({ message: t('common.uploadSuccess'), type: 'success' })
      loadFiles()
    } catch (e: any) {
      Toast.show({ message: e.message, type: 'error' })
    }
  }
  input.click()
}

function humanSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB'
  return (bytes / 1024 / 1024 / 1024).toFixed(1) + ' GB'
}

// ---- 应用管理 ----
const appList = ref<{ packageName: string }[]>([])
const appsShowSystem = ref(false)
const appsFilter = ref('')
const appsLoading = ref(false)

async function loadApps() {
  if (!connected.value) return
  appsLoading.value = true
  try {
    appList.value = await adbManager.listPackages(!appsShowSystem.value)
  } catch (e: any) {
    Toast.show({ message: e.message, type: 'error' })
  } finally {
    appsLoading.value = false
  }
}

async function exportApk(pkg: string) {
  try {
    const proc: any = await adbManager.spawnShell(`pm path ${pkg}`)
    const reader = proc.stdout.getReader()
    let text = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      text += new TextDecoder().decode(value)
    }
    const m = text.match(/package:(.+)/)
    if (!m) throw new Error('未找到 APK 路径')
    const apkPath = m[1].trim()
    const stream = await adbManager.downloadFile(apkPath)
    const blob = await readStreamToBlob(stream)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `${pkg}.apk`; a.click()
    URL.revokeObjectURL(url)
    Toast.show({ message: t('common.exportSuccess'), type: 'success' })
  } catch (e: any) {
    console.log(e)
    Toast.show({ message: e.message || t('common.exportFailed'), type: 'error' })
  }
}

async function uninstallApp(pkg: string) {
  const ok = await Confirm.show({ message: t('webAdb.uninstallConfirm', { pkg }) })
  if (!ok) return
  try {
    await adbManager.uninstallApp(pkg)
    Toast.show({ message: t('common.uninstallSuccess'), type: 'success' })
    loadApps()
  } catch (e: any) {
    Toast.show({ message: e.message, type: 'error' })
  }
}

function installApk() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.apk'
  input.onchange = async () => {
    const file = input.files?.[0]
    if (!file) return
    try {
      await adbManager.installApp(file)
      Toast.show({ message: t('common.installSuccess'), type: 'success' })
      loadApps()
    } catch (e: any) {
      Toast.show({ message: e.message, type: 'error' })
    }
  }
  input.click()
}

// ---- Shell ----
const shellCommand = ref('')
const shellOutput = ref('')
const shellShow = ref(false)
const shellRunning = ref(false)
const shellConfirmed = ref(false)

const shellPreRef = ref<HTMLPreElement | null>(null)

async function runShell() {
  if (!shellCommand.value.trim()) return
  if (!shellConfirmed.value) {
    const ok1 = await Confirm.show({ message: t('webAdb.shellConfirm1') })
    if (!ok1) return
    const ok2 = await Confirm.show({ message: t('webAdb.shellConfirm2') })
    if (!ok2) return
    shellConfirmed.value = true
  }
  shellShow.value = true
  shellRunning.value = true
  shellOutput.value += `$ ${shellCommand.value}\n`
  try {
    const proc: any = await adbManager.spawnShell(shellCommand.value.trim())
    const reader = proc.stdout.getReader()
    let text = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      text += new TextDecoder().decode(value)
    }
    shellOutput.value += text + '\n'
  } catch (e: any) {
    shellOutput.value += `Error: ${e.message}\n`
  } finally {
    shellRunning.value = false
  }
}

function scrollShellToBottom() {
  if (shellPreRef.value) {
    shellPreRef.value.scrollTop = shellPreRef.value.scrollHeight
  }
}

watch([shellOutput, shellShow], () => nextTick(scrollShellToBottom))

const helpSections = computed(() => [
  { titleKey: 'webAdb.helpTab.phoneSetup', bodyKey: 'webAdb.helpTab.phoneSetupBody', ordered: true },
  { titleKey: 'webAdb.helpTab.mouseOps', bodyKey: 'webAdb.helpTab.mouseOpsBody', ordered: false },
  { titleKey: 'webAdb.helpTab.keyInput', bodyKey: 'webAdb.helpTab.keyInputBody', ordered: false },
  { titleKey: 'webAdb.helpTab.sideBtns', bodyKey: 'webAdb.helpTab.sideBtnsBody', ordered: false },
  { titleKey: 'webAdb.helpTab.other', bodyKey: 'webAdb.helpTab.otherBody', ordered: false },
])

// ---- Tab 切换时自动加载数据 ----
function switchLeftTab(tab: LeftTab) {
  leftTab.value = tab
  if (tab === 'files') loadFiles()
  else if (tab === 'apps') loadApps()
  else if (tab === 'screen') nextTick(() => { if (connected.value) startScrcpy() })
}

// ---- 快捷操作 ----
async function takeScreenshot() {
  try {
    await adbManager.spawnShell('screencap -p /sdcard/screenshot.png')
    // Pull the screenshot
    const stream = await adbManager.downloadFile('/sdcard/screenshot.png')
    const blob = await readStreamToBlob(stream)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = 'screenshot.png'; a.click()
    URL.revokeObjectURL(url)
    Toast.show({ message: t('common.screenshotSaved'), type: 'success' })
  } catch (e: any) {
    Toast.show({ message: e.message, type: 'error' })
  }
}

async function rebootDevice(mode?: string) {
  const labels: Record<string, string> = { '': t('webAdb.advancedTab.reboot'), 'recovery': t('webAdb.advancedTab.recovery'), '-p': t('webAdb.advancedTab.shutdown') }
  const label = labels[mode ?? ''] || t('webAdb.advancedTab.reboot')
  if (!await Confirm.show({ message: t('webAdb.rebootConfirm', { action: label }) })) return
  try {
    await adbManager.spawnShell(`reboot ${mode ?? ''}`.trim())
    Toast.show({ message: mode === '-p' ? t('common.shutdownSuccess') : mode === 'recovery' ? t('common.recoverySuccess') : t('common.rebootSuccess'), type: 'success' })
  } catch (e: any) {
    Toast.show({ message: e.message, type: 'error' })
  }
}
</script>

<template>
  <div :class="[
    'w-full mx-auto p-4 text-black/85 dark:text-white/90 flex flex-col',
    fullscreen ? '!max-w-none !p-0 h-screen' : 'max-w-[1200px] max-xl:p-3.5 max-sm:p-2.5'
  ]">

    <!-- 头部 -->
    <div v-if="!fullscreen" class="text-center mb-4 flex-shrink-0 max-xl:mb-3.5">
      <h1 class="text-[1.6rem] font-semibold mb-[0.2rem] text-black/85 dark:text-white/95 flex items-center justify-center gap-2 max-xl:text-[1.4rem]">
        <i class="fab fa-android text-[1.4rem] text-primary-500"></i>
        {{ t('routes.安卓调试') }}
      </h1>
      <p class="text-sm text-black/60 dark:text-white/70 m-0 max-xl:text-[0.85rem]">{{ t('webAdb.subtitle') }}</p>
    </div>

    <!-- 不支持 WebUSB 提示 -->
    <div v-if="!supported" class="glass-card p-4 text-center mb-4">
      <p class="text-sm text-error m-0">
        <i class="fas fa-exclamation-triangle mr-1"></i>
        {{ t('webAdb.notSupported') }}
      </p>
    </div>

    <div :class="[
      'grid gap-4 flex-1 min-h-0',
      fullscreen ? 'grid-cols-1 !gap-0' : 'grid-cols-[1fr_360px] max-xl:grid-cols-1 max-xl:gap-3.5 max-xl:grid-rows-[auto_1fr]'
    ]">
      <!-- 左侧：设备控制 -->
      <div :class="['glass-card p-4 flex flex-col overflow-hidden', fullscreen ? '!p-2 !rounded-none !border-0 !bg-transparent !backdrop-blur-none !shadow-none' : 'max-sm:p-3']">

        <!-- 未连接提示 -->
        <div v-if="!connected" class="flex-1 flex items-center justify-center">
          <div class="text-center">
            <i class="fa-solid fa-mobile-screen text-[3rem] text-black/20 dark:text-white/20 mb-4 block"></i>
            <p class="text-sm text-black/50 dark:text-white/50">{{ t('webAdb.connectHint') }}</p>
          </div>
        </div>

        <!-- 已连接：Tab 栏 + 内容 -->
        <template v-else>
          <div class="flex flex-wrap gap-2 mb-4 flex-shrink-0">
            <button
              v-for="t in leftTabs" :key="t.key" @click="switchLeftTab(t.key)"
              class="py-1.5 px-3 text-[0.8rem] rounded-md border transition-all duration-200 cursor-pointer whitespace-nowrap font-medium"
              :class="leftTab === t.key
                ? 'bg-primary-500/[0.15] text-primary-500 border-primary-500/40 dark:bg-primary-500/[0.15] dark:text-[#6fa9ff] dark:border-primary-500/40'
                : 'bg-transparent text-primary-500 border-black/20 dark:border-white/20 hover:bg-primary-500/[0.15] hover:border-primary-500/40 dark:text-[#6fa9ff]'"
            >{{ t.label }}</button>
          </div>

          <!-- 屏幕 Tab -->
          <div v-show="leftTab === 'screen'" class="flex-1 flex flex-col min-h-0">
            <div class="flex-1 flex gap-2 min-h-0">
              <div class="flex-1 bg-black rounded-lg overflow-hidden flex items-center justify-center" :style="fullscreen ? '' : 'max-height:60vh'">
                <p v-if="!scrcpyRunning" class="text-white/60 text-sm">
                  <i class="fas fa-play-circle mr-1"></i>{{ t('webAdb.screenTab.startMirror') }}
                </p>
                <div ref="screenContainer" class="w-full h-full" :class="{ 'hidden': !scrcpyRunning }"></div>
              </div>
              <!-- 导航 + 操作按钮 -->
              <div v-if="scrcpyRunning" class="flex flex-col gap-1.5 justify-center flex-shrink-0">
                <button @click="rotateDevice()" :title="t('webAdb.navButtons.rotate')" class="w-9 h-9 rounded-full border border-black/25 dark:border-white/20 bg-black/[0.06] dark:bg-white/[0.08] text-black/70 dark:text-white/70 cursor-pointer hover:bg-black/[0.12] dark:hover:bg-white/[0.15] transition-colors flex items-center justify-center">
                  <i class="fas fa-sync-alt text-[0.55rem]"></i>
                </button>
                <button @click="takeScreenshot" :title="t('webAdb.navButtons.screenshot')" class="w-9 h-9 rounded-full border border-black/25 dark:border-white/20 bg-black/[0.06] dark:bg-white/[0.08] text-black/70 dark:text-white/70 cursor-pointer hover:bg-black/[0.12] dark:hover:bg-white/[0.15] transition-colors flex items-center justify-center">
                  <i class="fas fa-camera text-[0.55rem]"></i>
                </button>
                <button @click="toggleFullscreen()" :title="t('webAdb.navButtons.fullscreen')" class="w-9 h-9 rounded-full border border-black/25 dark:border-white/20 bg-black/[0.06] dark:bg-white/[0.08] text-black/70 dark:text-white/70 cursor-pointer hover:bg-black/[0.12] dark:hover:bg-white/[0.15] transition-colors flex items-center justify-center">
                  <i class="fas text-[0.55rem]" :class="fullscreen ? 'fa-compress' : 'fa-expand'"></i>
                </button>
                <div class="w-6 border-t border-black/10 dark:border-white/10 mx-auto my-1"></div>
                <button @click="sendKey(24)" :title="t('webAdb.navButtons.volUp')" class="w-9 h-9 rounded-full border border-black/25 dark:border-white/20 bg-black/[0.06] dark:bg-white/[0.08] text-black/70 dark:text-white/70 cursor-pointer hover:bg-black/[0.12] dark:hover:bg-white/[0.15] transition-colors flex items-center justify-center">
                  <i class="fas fa-plus text-[0.55rem]"></i>
                </button>
                <button @click="sendKey(25)" :title="t('webAdb.navButtons.volDown')" class="w-9 h-9 rounded-full border border-black/25 dark:border-white/20 bg-black/[0.06] dark:bg-white/[0.08] text-black/70 dark:text-white/70 cursor-pointer hover:bg-black/[0.12] dark:hover:bg-white/[0.15] transition-colors flex items-center justify-center">
                  <i class="fas fa-minus text-[0.55rem]"></i>
                </button>
                <button @click="sendKey(26)" :title="t('webAdb.navButtons.power')" class="w-9 h-9 rounded-full border border-black/25 dark:border-white/20 bg-black/[0.06] dark:bg-white/[0.08] text-black/70 dark:text-white/70 cursor-pointer hover:bg-black/[0.12] dark:hover:bg-white/[0.15] transition-colors flex items-center justify-center">
                  <i class="fas fa-power-off text-[0.55rem]"></i>
                </button>
                <div class="w-6 border-t border-black/10 dark:border-white/10 mx-auto my-1"></div>
                <button @click="sendKey(3)" :title="t('webAdb.navButtons.home')" class="w-9 h-9 rounded-full border border-black/25 dark:border-white/20 bg-black/[0.06] dark:bg-white/[0.08] text-black/70 dark:text-white/70 cursor-pointer hover:bg-black/[0.12] dark:hover:bg-white/[0.15] transition-colors flex items-center justify-center">
                  <i class="fas fa-home text-[0.65rem]"></i>
                </button>
                <button @click="sendKey(187)" :title="t('webAdb.navButtons.recent')" class="w-9 h-9 rounded-full border border-black/25 dark:border-white/20 bg-black/[0.06] dark:bg-white/[0.08] text-black/70 dark:text-white/70 cursor-pointer hover:bg-black/[0.12] dark:hover:bg-white/[0.15] transition-colors flex items-center justify-center">
                  <i class="fas fa-bars text-[0.55rem]"></i>
                </button>
                <button @click="sendKey(4)" :title="t('webAdb.navButtons.back')" class="w-9 h-9 rounded-full border border-black/25 dark:border-white/20 bg-black/[0.06] dark:bg-white/[0.08] text-black/70 dark:text-white/70 cursor-pointer hover:bg-black/[0.12] dark:hover:bg-white/[0.15] transition-colors flex items-center justify-center">
                  <i class="fas fa-arrow-left text-[0.65rem]"></i>
                </button>
              </div>
            </div>
          </div>

          <!-- 文件 Tab -->
          <div v-if="leftTab === 'files'" class="flex-1 flex flex-col min-h-0" :style="fullscreen ? '' : 'max-height:60vh'">
            <div class="flex items-center gap-2 mb-3 flex-shrink-0">
              <button @click="goParent" class="py-1 px-2 text-xs rounded border border-black/20 dark:border-white/20 bg-transparent text-primary-500 cursor-pointer hover:bg-primary-500/[0.15]">
                <i class="fas fa-arrow-up"></i>
              </button>
              <input v-model="filePath" @keyup.enter="loadFiles" class="flex-1 py-1 px-2 text-xs rounded border border-black/20 dark:border-white/20 bg-white/80 dark:bg-[rgba(30,30,40,0.6)] text-black/85 dark:text-white/90 outline-none focus:border-primary-500/60">
              <button @click="loadFiles" class="py-1 px-2 text-xs rounded border border-black/20 dark:border-white/20 bg-transparent text-primary-500 cursor-pointer hover:bg-primary-500/[0.15]">
                <i class="fas fa-sync-alt"></i>
              </button>
              <button @click="uploadFile" class="py-1 px-2 text-xs rounded border border-black/20 dark:border-white/20 bg-transparent text-primary-500 cursor-pointer hover:bg-primary-500/[0.15]">
                <i class="fas fa-upload"></i>
              </button>
            </div>
            <div class="flex-1 overflow-auto min-h-0">
              <p v-if="filesLoading" class="text-sm text-black/40 dark:text-white/40 text-center py-4">{{ t('webAdb.filesTab.loading') }}</p>
              <div v-else-if="fileEntries.length === 0" class="text-sm text-black/40 dark:text-white/40 text-center py-4">{{ t('webAdb.filesTab.empty') }}</div>
              <div
                v-for="entry in fileEntries" :key="entry.name"
                class="flex items-center gap-2 py-2 px-2 rounded-lg cursor-pointer transition-colors hover:bg-primary-500/[0.1]"
                @click="entry.isDir ? enterDir(entry.name) : downloadFile(entry.name)"
              >
                <i :class="entry.isDir ? 'fas fa-folder text-yellow-500' : 'fas fa-file text-black/40 dark:text-white/40'" class="text-sm w-5 text-center"></i>
                <span class="flex-1 text-sm text-black/80 dark:text-white/80 truncate">{{ entry.name }}</span>
                <span v-if="!entry.isDir" class="text-xs text-black/40 dark:text-white/40 flex-shrink-0">{{ humanSize(entry.size) }}</span>
              </div>
            </div>
          </div>

          <!-- 应用 Tab -->
          <div v-if="leftTab === 'apps'" class="flex-1 flex flex-col min-h-0" :style="fullscreen ? '' : 'max-height:60vh'">
            <div class="flex items-center gap-2 mb-3 flex-shrink-0">
              <button
                @click="appsShowSystem = !appsShowSystem; loadApps()"
                class="py-1 px-3 text-xs rounded-md border transition-all cursor-pointer"
                :class="appsShowSystem
                  ? 'bg-primary-500/[0.15] text-primary-500 border-primary-500/40'
                  : 'bg-transparent text-primary-500 border-black/20 dark:border-white/20 hover:bg-primary-500/[0.15]'"
              >{{ t('webAdb.appsTab.systemApps') }}</button>
              <button @click="loadApps" class="py-1 px-2 text-xs rounded border border-black/20 dark:border-white/20 bg-transparent text-primary-500 cursor-pointer hover:bg-primary-500/[0.15]">
                <i class="fas fa-sync-alt"></i>
              </button>
              <button @click="installApk" class="py-1 px-2 text-xs rounded border border-black/20 dark:border-white/20 bg-transparent text-primary-500 cursor-pointer hover:bg-primary-500/[0.15]">
                <i class="fas fa-plus"></i> {{ t('webAdb.appsTab.install') }}
              </button>
            </div>
            <input v-model="appsFilter" :placeholder="t('webAdb.appsTab.filter')" class="w-full py-1 px-2 text-xs rounded border border-black/20 dark:border-white/20 bg-white/80 dark:bg-[rgba(30,30,40,0.6)] text-black/85 dark:text-white/90 outline-none mb-2 flex-shrink-0 focus:border-primary-500/60">
            <div class="flex-1 overflow-auto min-h-0">
              <p v-if="appsLoading" class="text-sm text-black/40 dark:text-white/40 text-center py-4">{{ t('webAdb.appsTab.loading') }}</p>
              <div
                v-for="app in appList.filter(a => !appsFilter || a.packageName.toLowerCase().includes(appsFilter.toLowerCase()))" :key="app.packageName"
                class="flex items-center gap-2 py-1.5 px-2 rounded-lg transition-colors hover:bg-primary-500/[0.1]"
              >
                <i class="fas fa-cube text-sm w-5 text-center flex-shrink-0" :class="app.packageName.startsWith('com.android.') || app.packageName.startsWith('com.google.') ? 'text-yellow-500' : 'text-primary-500'"></i>
                <span class="flex-1 text-xs text-black/80 dark:text-white/80 truncate" :title="app.packageName">{{ app.packageName }}</span>
                <button @click="exportApk(app.packageName)" class="py-0.5 px-2 text-xs rounded border border-black/20 dark:border-white/20 bg-transparent text-primary-500 cursor-pointer hover:bg-primary-500/[0.1] flex-shrink-0">{{ t('webAdb.appsTab.export') }}</button>
                <button @click="uninstallApp(app.packageName)" class="py-0.5 px-2 text-xs rounded border border-error/30 text-error bg-transparent cursor-pointer hover:bg-error/10 flex-shrink-0">{{ t('webAdb.appsTab.uninstall') }}</button>
              </div>
            </div>
          </div>

        </template>
        </div>

        <!-- 右侧：设备信息 -->
        <div v-if="!fullscreen" class="flex flex-col">
          <div class="glass-card p-4 flex flex-col flex-1 max-sm:p-3">
            <!-- 右侧 Tab -->
            <div class="flex flex-wrap gap-2 mb-4 flex-shrink-0">
              <button
                v-for="t in rightTabs" :key="t.key" @click="rightTab = t.key"
                class="py-1.5 px-3 text-[0.8rem] rounded-md border transition-all duration-200 cursor-pointer whitespace-nowrap font-medium"
                :class="rightTab === t.key
                  ? 'bg-primary-500/[0.15] text-primary-500 border-primary-500/40 dark:bg-primary-500/[0.15] dark:text-[#6fa9ff] dark:border-primary-500/40'
                  : 'bg-transparent text-primary-500 border-black/20 dark:border-white/20 hover:bg-primary-500/[0.15] hover:border-primary-500/40 dark:text-[#6fa9ff]'"
              >{{ t.label }}</button>
            </div>

            <!-- 概览 Tab -->
            <div v-if="rightTab === 'overview'" class="flex-1 flex flex-col gap-4">
              <!-- 连接控制 -->
              <div v-if="!connected" class="text-center py-4">
                <p class="text-sm text-black/50 dark:text-white/50 mb-3">{{ t('webAdb.connectHint') }}</p>
                <Btn @click="connect" :status="connecting ? 'loading' : 'normal'" class="w-full">
                  <i class="fas fa-plug"></i>
                  <i v-if="connecting" class="fas fa-spinner fa-spin mr-1"></i>
                  {{ connecting ? t('webAdb.connecting') : t('webAdb.connectDevice') }}
                </Btn>
              </div>
              <template v-else>
                <div class="flex items-center gap-2 mb-1">
                  <span class="w-2 h-2 rounded-full bg-green-500 inline-block"></span>
                  <span class="text-sm text-black/70 dark:text-white/70">{{ t('webAdb.overviewTab.connected', { name: state.deviceInfo?.model || state.serial }) }}</span>
                </div>
                <div class="flex gap-2">
                  <Btn @click="startScrcpy" :status="scrcpyRunning ? 'disabled' : 'normal'" class="text-sm flex-1">
                    <i class="fas fa-play"></i> {{ t('webAdb.overviewTab.mirror') }}
                  </Btn>
                  <Btn @click="disconnect" class="text-sm flex-1">
                    <i class="fas fa-unlink"></i> {{ t('webAdb.overviewTab.disconnect') }}
                  </Btn>
                </div>
              </template>

              <div class="grid grid-cols-2 gap-3">
                <div class="bg-white/40 dark:bg-white/[0.06] rounded-lg p-3">
                  <div class="text-xs text-black/40 dark:text-white/40 mb-1">{{ t('webAdb.overviewTab.model') }}</div>
                  <div class="text-sm text-black/80 dark:text-white/80 font-medium">{{ state.deviceInfo?.model ?? '--' }}</div>
                </div>
                <div class="bg-white/40 dark:bg-white/[0.06] rounded-lg p-3">
                  <div class="text-xs text-black/40 dark:text-white/40 mb-1">{{ t('webAdb.overviewTab.brand') }}</div>
                  <div class="text-sm text-black/80 dark:text-white/80 font-medium">{{ state.deviceInfo?.brand ?? '--' }}</div>
                </div>
                <div class="bg-white/40 dark:bg-white/[0.06] rounded-lg p-3">
                  <div class="text-xs text-black/40 dark:text-white/40 mb-1">{{ t('webAdb.overviewTab.serial') }}</div>
                  <div class="text-sm text-black/80 dark:text-white/80 font-medium truncate">{{ state.serial || '--' }}</div>
                </div>
                <div class="bg-white/40 dark:bg-white/[0.06] rounded-lg p-3">
                  <div class="text-xs text-black/40 dark:text-white/40 mb-1">{{ t('webAdb.overviewTab.androidVer') }}</div>
                  <div class="text-sm text-black/80 dark:text-white/80 font-medium">{{ state.deviceInfo?.androidVersion ?? '--' }}</div>
                </div>
                <div class="bg-white/40 dark:bg-white/[0.06] rounded-lg p-3">
                  <div class="text-xs text-black/40 dark:text-white/40 mb-1">{{ t('webAdb.overviewTab.battery') }}</div>
                  <div class="text-sm text-black/80 dark:text-white/80 font-medium">{{ state.deviceInfo?.batteryLevel ?? '--' }}</div>
                </div>
                <div class="col-span-2 bg-white/40 dark:bg-white/[0.06] rounded-lg p-3">
                  <div class="text-xs text-black/40 dark:text-white/40 mb-1">{{ t('webAdb.overviewTab.storage') }}</div>
                  <div class="text-sm text-black/80 dark:text-white/80 font-medium">{{ state.deviceInfo?.storageInfo ?? '--' }}</div>
                </div>
              </div>

            </div>

            <!-- 高级 Tab -->
            <div v-if="rightTab === 'advanced'" class="flex-1 flex flex-col gap-3 min-h-0" :class="{ 'opacity-40 pointer-events-none': !connected }">
              <div class="flex gap-2">
                <button @click="rebootDevice('-p')" class="flex-1 py-2 px-2 text-xs rounded-lg border border-error/20 bg-error/5 text-error cursor-pointer transition-all hover:bg-error/10 hover:border-error/40">
                  <i class="fas fa-power-off mr-1"></i>{{ t('webAdb.advancedTab.shutdown') }}
                </button>
                <button @click="rebootDevice()" class="flex-1 py-2 px-2 text-xs rounded-lg border border-error/20 bg-error/5 text-error cursor-pointer transition-all hover:bg-error/10 hover:border-error/40">
                  <i class="fas fa-redo mr-1"></i>{{ t('webAdb.advancedTab.reboot') }}
                </button>
                <button @click="rebootDevice('recovery')" class="flex-1 py-2 px-2 text-xs rounded-lg border border-error/20 bg-error/5 text-error cursor-pointer transition-all hover:bg-error/10 hover:border-error/40">
                  <i class="fas fa-first-aid mr-1"></i>{{ t('webAdb.advancedTab.recovery') }}
                </button>
              </div>
              <button @click="installApk" class="py-2.5 px-4 text-sm rounded-lg border border-black/20 dark:border-white/20 bg-white/40 dark:bg-white/[0.06] text-black/70 dark:text-white/70 cursor-pointer transition-all hover:bg-primary-500/[0.1] hover:border-primary-500/40 hover:text-primary-500">
                <i class="fas fa-box mr-2"></i>{{ t('webAdb.advancedTab.install') }}
              </button>
              <!-- Shell -->
              <div class="flex gap-2">
                <button @click="shellShow = !shellShow" class="py-1.5 px-3 text-xs rounded-lg border border-black/20 dark:border-white/20 bg-transparent text-primary-500 cursor-pointer hover:bg-primary-500/[0.1] flex-shrink-0">
                  <i class="fas mr-1" :class="shellShow ? 'fa-chevron-down' : 'fa-chevron-right'"></i>Shell
                </button>
                <input
                  v-model="shellCommand"
                  @keyup.enter="runShell"
                  :placeholder="t('webAdb.advancedTab.shellPlaceholder')"
                  class="flex-1 py-1.5 px-3 text-xs rounded-lg border border-black/20 dark:border-white/20 bg-white/80 dark:bg-[rgba(30,30,40,0.6)] text-black/85 dark:text-white/90 outline-none focus:border-primary-500/60"
                />
                <button @click="runShell" :disabled="shellRunning" class="py-1.5 px-3 text-xs rounded-lg border border-black/20 dark:border-white/20 bg-white/40 dark:bg-white/[0.08] text-primary-500 cursor-pointer hover:bg-primary-500/[0.1] hover:border-primary-500/40 disabled:opacity-50 disabled:cursor-not-allowed">{{ t('webAdb.advancedTab.run') }}</button>
              </div>
              <pre ref="shellPreRef" v-if="shellShow" class="flex-1 overflow-auto min-h-0 text-xs text-black/80 dark:text-white/80 bg-black/[0.04] dark:bg-white/[0.04] rounded-lg p-2 m-0 whitespace-pre-wrap font-mono" style="max-height:120px">{{ shellOutput || t('webAdb.advancedTab.waiting') }}</pre>
            </div>
            <!-- 说明 Tab -->
            <div v-if="rightTab === 'help'" class="flex-1 flex flex-col gap-4 overflow-auto">
              <div v-for="section in helpSections" :key="section.titleKey">
                <p class="font-medium text-black/85 dark:text-white/90 mb-1 text-sm">{{ t(section.titleKey) }}</p>
                <div :class="section.ordered ? 'm-0 pl-5 space-y-1 text-xs text-black/70 dark:text-white/80' : 'm-0 pl-5 space-y-1 text-xs text-black/70 dark:text-white/80'" :style="{ listStyleType: section.ordered ? 'decimal' : 'disc' }">
                  <div v-for="(line, i) in t(section.bodyKey).split('\\n')" :key="i">{{ section.ordered ? `${i + 1}. ${line}` : line }}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
  </div>
</template>

<style scoped>
::-webkit-scrollbar {
  width: 5px;
  height: 5px;
}
::-webkit-scrollbar-track {
  background: transparent;
}
::-webkit-scrollbar-thumb {
  background: rgba(128, 128, 128, 0.3);
  border-radius: 3px;
}
::-webkit-scrollbar-thumb:hover {
  background: rgba(128, 128, 128, 0.5);
}
</style>

