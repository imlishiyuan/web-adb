/* eslint-disable @typescript-eslint/no-explicit-any */
import { Adb, AdbDaemonTransport, AdbShellProtocolSubprocessService, AdbSubprocessService } from '@yume-chan/adb'
import { AdbDaemonWebUsbDeviceManager } from '@yume-chan/adb-daemon-webusb'
import AdbWebCredentialManager from '@yume-chan/adb-credential-web'
import { AdbScrcpyClient, AdbScrcpyOptionsLatest } from '@yume-chan/adb-scrcpy'
import { WebCodecsVideoDecoder, InsertableStreamVideoFrameRenderer } from '@yume-chan/scrcpy-decoder-webcodecs'
import { ScrcpyVideoCodecId } from '@yume-chan/scrcpy'
import { PackageManager } from '@yume-chan/android-bin'
import { reactive } from 'vue'

export interface DeviceInfo {
  model: string
  brand: string
  androidVersion: string
  serial: string
  batteryLevel: string
  storageInfo: string
}

async function shellText(adb: Adb, cmd: string): Promise<string> {
  const spawner = new AdbShellProtocolSubprocessService(adb)
  const proc: any = await spawner.spawn(cmd.split(' '))
  const reader = proc.stdout.getReader()
  let result = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    result += new TextDecoder().decode(value)
  }
  // Also read stderr if available
  if (proc.stderr) {
    const errReader = proc.stderr.getReader()
    try {
      while (true) {
        const { done: errDone, value: errVal } = await errReader.read()
        if (errDone) break
        result += new TextDecoder().decode(errVal)
      }
    } catch { /* ignore stderr */ }
  }
  await proc.exit
  return result
}

class AdbManager {
  private _manager?: AdbDaemonWebUsbDeviceManager
  private _adb?: Adb
  private _scrcpyClient?: any
  private _deviceClose?: () => Promise<void>

  state = reactive({
    connected: false,
    connecting: false,
    serial: '',
    deviceInfo: null as DeviceInfo | null,
  })

  get adb() { return this._adb }
  get supported() { return !!(globalThis as any).navigator?.usb }

  async connect(): Promise<void> {
    if (!(globalThis as any).navigator?.usb) throw new Error('当前浏览器不支持 WebUSB，请使用 Chrome 或 Edge')
    this.state.connecting = true
    try {
      this._manager = AdbDaemonWebUsbDeviceManager.BROWSER!
      const device: any = await Promise.race([
        this._manager.requestDevice(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('连接超时，请重试')), 30000)),
      ])
      const connection = await device.connect()
      const cred = new AdbWebCredentialManager()
      const transport = await AdbDaemonTransport.authenticate({
        serial: device.serial,
        connection,
        credentialStore: cred,
      } as any)
      this._adb = new Adb(transport)
      this._deviceClose = async () => {
        try { device.dispose?.() } catch (e) { console.warn('device dispose failed:', e) }
        try { await device.close?.() } catch (e) { console.warn('device close failed:', e) }
      }
      this.state.serial = device.serial
      this.state.connected = true
      await this.refreshDeviceInfo()
    } finally {
      this.state.connecting = false
    }
  }

  async disconnect(): Promise<void> {
    this.stopScrcpy()
    // 先关 ADB 传输层，停止所有 USB 流量
    if (this._adb) {
      try { await this._adb.close() } catch {}
      this._adb = undefined
    }
    // 释放 WebUSB 设备
    if (this._deviceClose) {
      await this._deviceClose()
      this._deviceClose = undefined
    }
    this._manager = undefined
    this.state.connected = false
    this.state.deviceInfo = null
  }

  async refreshDeviceInfo(): Promise<void> {
    if (!this._adb) return
    try {
      const propsText = await shellText(this._adb, 'getprop')
      const props: Record<string, string> = {}
      for (const line of propsText.split('\n')) {
        const m = line.match(/\[(.+?)\]:\s*\[(.*?)\]/)
        if (m) props[m[1]] = m[2]
      }
      const batteryText = await shellText(this._adb, 'dumpsys battery')
      const batteryM = batteryText.match(/level:\s*(\d+)/)
      const storageText = await shellText(this._adb, 'df -h /data')
      const lines = storageText.trim().split('\n')
      let storageInfo = '--'
      if (lines.length > 1) {
        const cols = lines[1].split(/\s+/)
        storageInfo = `${cols[2] ?? '--'} / ${cols[1] ?? '--'} (${cols[4] ?? '--'})`
      }
      this.state.deviceInfo = {
        model: props['ro.product.marketname'] || props['ro.product.model'] || '--',
        brand: props['ro.product.brand'] ?? '--',
        androidVersion: props['ro.build.version.release'] ?? '--',
        serial: this.state.serial,
        batteryLevel: batteryM ? `${batteryM[1]}%` : '--',
        storageInfo,
      }
    } catch (e: any) {
      console.error('refreshDeviceInfo failed:', e)
      this.state.deviceInfo = null
    }
  }

  // ---- Scrcpy ----
  private _scrcpyServerVersion = '3.3.3'
  private _serverPath = '/data/local/tmp/scrcpy-server.jar'

  stopScrcpy(): void {
    if (this._scrcpyClient) {
      try { this._scrcpyClient.process?.kill?.() } catch {}
      try { this._scrcpyClient.dispose?.() } catch {}
      this._scrcpyClient = undefined
    }
    if (this._audioCtx) {
      this._audioAbort?.abort()
      this._audioCtx.close().catch(() => {})
      this._audioCtx = null
      this._audioAbort = undefined
    }
  }

  private _audioAbort?: AbortController

  async startScrcpy(): Promise<{ client: any; element: HTMLVideoElement; controller: any; videoStream: any }> {
    if (!this._adb) throw new Error('设备未连接')
    // 先清理旧连接
    this.stopScrcpy()

    const resp = await fetch(`/server/scrcpy-server-v${this._scrcpyServerVersion}`)
    if (!resp.ok) throw new Error(`加载 scrcpy server 失败: ${resp.status}`)
    const blob = await resp.blob()
    await AdbScrcpyClient.pushServer(this._adb as any, blob.stream() as any, this._serverPath)

    const subprocess = new AdbSubprocessService(this._adb)
    const options = new AdbScrcpyOptionsLatest(
      { control: true, audio: true, audioCodec: 'raw' } as any,
      { spawner: (subprocess as any).noneProtocol },
    )

    let client: any
    try {
      client = await AdbScrcpyClient.start(this._adb as any, this._serverPath, options as any)
    } catch (e: any) {
      const output = e.output?.join?.('\n') || ''
      throw new Error(`scrcpy 启动失败:\n${output}`)
    }
    this._scrcpyClient = client

    const renderer = new InsertableStreamVideoFrameRenderer()
    const decoder = new WebCodecsVideoDecoder({
      codec: ScrcpyVideoCodecId.H264,
      renderer: renderer as any,
    })
    renderer.element.style.width = '100%'
    renderer.element.style.height = '100%'
    renderer.element.style.objectFit = 'contain'
    const videoStream: any = await client.videoStream
    if (videoStream?.stream) {
      videoStream.stream.pipeTo(decoder.writable).catch(() => {})
    }

    // 音频
    const audioStream: any = await client.audioStream
    if (audioStream?.type === 'success' && audioStream.stream) {
      this._playAudio(audioStream)
    } else {
      console.log('scrcpy audio:', audioStream?.type || 'not available')
    }

    return { client, element: renderer.element, controller: client.controller, videoStream }
  }

  private _audioCtx: AudioContext | null = null

  private _playAudio(meta: any) {
    const sampleRate = meta.sampleRate || 48000
    const channels = meta.channels || 2
    const ctx = new AudioContext({ sampleRate })
    this._audioCtx = ctx
    this._audioAbort = new AbortController()
    const signal = this._audioAbort.signal
    const reader = meta.stream.getReader()

    const pump = async () => {
      await ctx.resume()
      if (signal.aborted) return
      let nextStartTime = ctx.currentTime
      while (true) {
        const { done, value } = await reader.read()
        if (done || signal.aborted) break
        if (!value || value.type !== 'data' || !value.data?.length) continue
        const pcm = new Int16Array(value.data.buffer, value.data.byteOffset, value.data.length / 2)
        const frameCount = Math.floor(pcm.length / channels)
        if (frameCount === 0) continue
        if (signal.aborted) break
        const buffer = ctx.createBuffer(channels, frameCount, sampleRate)
        for (let ch = 0; ch < channels; ch++) {
          const data = buffer.getChannelData(ch)
          for (let i = 0; i < frameCount; i++) {
            data[i] = pcm[i * channels + ch] / 32768
          }
        }
        if (signal.aborted) break
        const source = ctx.createBufferSource()
        source.buffer = buffer
        source.connect(ctx.destination)
        const duration = frameCount / sampleRate
        const t = Math.max(nextStartTime, ctx.currentTime)
        source.start(t)
        nextStartTime = t + duration
      }
    }
    pump().catch(() => {})
  }
  get scrcpyClient() { return this._scrcpyClient }

  // ---- File Management ----
  async listFiles(path: string): Promise<{ name: string; size: number; isDir: boolean }[]> {
    if (!this._adb) throw new Error('设备未连接')
    const sync: any = await (this._adb.sync as any)()
    const entries: any[] = await sync.readdir(path)
    return entries.map((e: any) => ({ name: e.name, size: Number(e.size), isDir: (e.mode & 0o170000) === 0o040000 }))
  }

  async downloadFile(path: string): Promise<any> {
    if (!this._adb) throw new Error('设备未连接')
    const sync: any = await (this._adb.sync as any)()
    return sync.read(path)
  }

  async uploadFile(path: string, blob: Blob): Promise<void> {
    if (!this._adb) throw new Error('设备未连接')
    const sync: any = await (this._adb.sync as any)()
    await sync.write({ filename: path, file: blob.stream() as any, mtime: Date.now() / 1000 } as any)
  }

  // ---- App Management ----
  async listPackages(thirdPartyOnly = false): Promise<{ packageName: string }[]> {
    if (!this._adb) throw new Error('设备未连接')
    const pm = new PackageManager(this._adb as any)
    const pkgs: { packageName: string }[] = []
    for await (const pkg of pm.listPackages(thirdPartyOnly ? { listThirdParty: true as const } : ({} as any))) {
      pkgs.push({ packageName: pkg.packageName })
    }
    return pkgs
  }

  async uninstallApp(packageName: string): Promise<void> {
    if (!this._adb) throw new Error('设备未连接')
    const pm = new PackageManager(this._adb as any)
    await pm.uninstall(packageName)
  }

  async installApp(blob: Blob): Promise<void> {
    if (!this._adb) throw new Error('设备未连接')
    const pm = new PackageManager(this._adb as any)
    await pm.pushAndInstallStream(blob.stream() as any)
  }

  // ---- Shell ----
  async spawnShell(command: string): Promise<any> {
    if (!this._adb) throw new Error('设备未连接')
    const spawner = new AdbShellProtocolSubprocessService(this._adb as any)
    return spawner.spawn(command.split(' '))
  }
}

export const adbManager = new AdbManager()
