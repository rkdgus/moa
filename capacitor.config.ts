import type { CapacitorConfig } from '@capacitor/cli'

// 앱은 배포된 웹을 그대로 띄운다: 웹을 고치면 앱 재설치 없이 반영된다.
const config: CapacitorConfig = {
  appId: 'com.moa.ledger',
  appName: '모아가계부',
  webDir: 'dist',
  // 웹이 뜨기 전 빈 화면도 앱 바탕색(크림)으로
  backgroundColor: '#FAF6F0',
  plugins: {
    // Capacitor 내장 SystemBars는 기본값(DEFAULT)이면 폰 다크 모드를 따라 아이콘을 흰색으로 바꾼다.
    // 앱 바탕은 늘 밝은 크림색이니 아이콘을 항상 진한 색(LIGHT 스타일)으로 고정한다.
    SystemBars: { style: 'LIGHT' },
  },
  server: {
    url: 'https://moa-ledger.pages.dev',
    androidScheme: 'https',
  },
}

export default config
