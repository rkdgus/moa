import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'

export function Button({ className = '', variant = 'primary', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' }) {
  const styles = {
    primary: 'bg-ink text-cream disabled:bg-[#D9CFC3] disabled:text-white',
    ghost: `${/\bbg-/.test(className) ? '' : 'bg-white'} text-ink`,
    danger: 'bg-rose text-danger',
  }[variant]
  return <button className={`rounded-2xl px-4 py-3.5 font-semibold transition active:scale-[0.98] ${styles} ${className}`} {...p} />
}

export function Field({ label, className = '', ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-muted">{label}</span>
      <input className={`w-full rounded-2xl ${/\bbg-/.test(className) ? '' : 'bg-white'} px-4 py-3.5 text-base text-ink outline-none placeholder:text-muted/60 focus:ring-2 focus:ring-ink/15 ${className}`} {...p} />
    </label>
  )
}

export function Page({ title, children, action, eyebrow }: { title: string; children: ReactNode; action?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mx-auto max-w-xl px-4 pb-32 pt-3">
      <div className="mb-4 flex items-end justify-between px-1">
        <div>
          {eyebrow && <p className="text-sm font-medium text-muted">{eyebrow}</p>}
          <h1 className="text-[26px] font-extrabold leading-tight">{title}</h1>
        </div>
        {action}
      </div>
      {children}
    </div>
  )
}

/** 흰 둥근 카드 */
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-[28px] bg-white p-[18px] ${className}`}>{children}</section>
}

export type TileTone = 'ink' | 'peach' | 'sky' | 'mint' | 'lavender' | 'rose'

const TILE: Record<TileTone, string> = {
  ink: 'bg-ink text-cream',
  peach: 'bg-peach text-ink',
  sky: 'bg-sky text-ink',
  mint: 'bg-mint text-ink',
  lavender: 'bg-lavender text-ink',
  rose: 'bg-rose text-ink',
}

/** 색 타일 (홈 벤토 등) */
export function Tile({ tone, children, className = '' }: { tone: TileTone; children: ReactNode; className?: string }) {
  return <div className={`rounded-[28px] p-[18px] ${TILE[tone]} ${className}`}>{children}</div>
}

/** 카드 안 작은 제목 줄 */
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <h2 className="text-[17px] font-bold">{children}</h2>
      {action}
    </div>
  )
}
