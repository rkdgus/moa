import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'

export function Button({ className = '', variant = 'primary', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' }) {
  const styles = {
    primary: 'bg-teal-700 text-white disabled:bg-gray-300',
    ghost: 'bg-gray-100 text-gray-800',
    danger: 'bg-red-50 text-red-700',
  }[variant]
  return <button className={`rounded-xl px-4 py-3 font-semibold ${styles} ${className}`} {...p} />
}

export function Field({ label, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-gray-600">{label}</span>
      <input className="w-full rounded-xl border border-gray-300 px-3 py-3 text-base" {...p} />
    </label>
  )
}

export function Page({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-auto max-w-xl px-4 pb-28 pt-4">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold">{title}</h1>
        {action}
      </div>
      {children}
    </div>
  )
}
