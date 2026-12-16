const TONES = [
  { tone: 'peach', cls: 'bg-[#FFE8D6]' },
  { tone: 'mint', cls: 'bg-mint' },
  { tone: 'sky', cls: 'bg-[#DCEBFF]' },
  { tone: 'lavender', cls: 'bg-lavender' },
  { tone: 'rose', cls: 'bg-rose' },
] as const

/** 카테고리 이모지를 파스텔 둥근 타일에 담는다. 색은 카테고리 순서로 5색을 돌려 쓴다. */
export default function CategoryIcon({ icon, index, size = 'md' }: { icon: string | null; index: number; size?: 'sm' | 'md' }) {
  const t = TONES[((index % 5) + 5) % 5]
  const box = size === 'sm' ? 'h-9 w-9 rounded-xl text-lg' : 'h-11 w-11 rounded-2xl text-xl'
  return (
    <span data-tone={t.tone} className={`inline-flex shrink-0 items-center justify-center ${box} ${t.cls}`} aria-hidden>
      <span>{icon || '•'}</span>
    </span>
  )
}
