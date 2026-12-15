import { isNativeApp } from './moaBridge'

/**
 * 브라우저에서만 오프라인용 서비스 워커를 등록한다.
 * 안드로이드 앱에서는 캐시된 페이지가 폰 기능 연결(Capacitor 브리지)을 잃을 수 있어 등록하지 않는다.
 */
export async function registerServiceWorker(): Promise<void> {
  if (isNativeApp()) return
  const { registerSW } = await import('virtual:pwa-register')
  registerSW({ immediate: true })
}
