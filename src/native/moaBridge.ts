import { Capacitor, registerPlugin } from '@capacitor/core'

export interface BridgeStatus {
  listenerEnabled: boolean
  batteryOptimizationIgnored: boolean
  connected: boolean
  queued: number
  lastSentAt: string | null
  /** 서버에서 이 폰 연결이 끊김 (대기열은 남아 있음) */
  revoked: boolean
  lastError: string | null
}

export interface MoaBridgePlugin {
  getStatus(): Promise<BridgeStatus>
  openListenerSettings(): Promise<void>
  requestIgnoreBatteryOptimization(): Promise<void>
  connect(opts: { deviceKey: string; supabaseUrl: string; anonKey: string }): Promise<void>
  disconnect(): Promise<void>
  /** 파일을 앱 임시 폴더에 쓰고 공유 창을 연다 (0.3.2부터) */
  shareFile(opts: { name: string; base64: string; mimeType: string }): Promise<void>
}

/** 안드로이드 moa 앱 안에서 열렸는지 (일반 브라우저면 false) */
export const isNativeApp = (): boolean => Capacitor.isNativePlatform()

export const MoaBridge = registerPlugin<MoaBridgePlugin>('MoaBridge')
