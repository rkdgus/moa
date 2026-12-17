import type { CapacitorConfig } from '@capacitor/cli'

// 앱은 배포된 웹을 그대로 띄운다: 웹을 고치면 앱 재설치 없이 반영된다.
const config: CapacitorConfig = {
  appId: 'com.moa.ledger',
  appName: '모아가계부',
  webDir: 'dist',
  // 웹이 뜨기 전 빈 화면도 앱 바탕색(크림)으로
  backgroundColor: '#FAF6F0',
  server: {
    url: 'https://moa-ledger.pages.dev',
    androidScheme: 'https',
  },
}

export default config
