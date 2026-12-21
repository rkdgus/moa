export type TxType = 'income' | 'expense'
export type TxStatus = 'pending' | 'confirmed'
export type TxSource = 'manual' | 'notification' | 'excel'
export type PaymentMethod = 'cash' | 'card' | 'bank'

export interface Transaction {
  id: string
  household_id: string
  occurred_at: string
  amount: number | null
  type: TxType
  category_id: string | null
  memo: string | null
  merchant: string | null
  author_id: string | null
  source: TxSource
  status: TxStatus
  created_at: string
  updated_at: string
  card_id?: string | null
  card_issuer?: string | null
  card_last4?: string | null
  installment_plan_id?: string | null
  installment_seq?: number | null
  original_currency?: string | null
  original_amount?: number | null
  payment_method?: PaymentMethod | null
  /** 은행 입출금 알림으로 생긴 내역의 은행 (notifications/bank.ts 의 Bank) */
  bank?: string | null
  cancelled_at?: string | null
}

export interface Card {
  id: string
  household_id: string
  owner_id: string | null
  issuer: 'samsung' | 'lotte' | 'kb' | 'nh' | 'shinhan' | 'hyundai' | 'woori' | 'hana' | 'bc'
  last4: string | null
  nickname: string | null
  /** 한 달 실적 목표 (원). 없으면 실적을 따지지 않는 카드 */
  monthly_goal?: number | null
}

export interface Category {
  id: string
  household_id: string
  name: string
  type: TxType
  icon: string | null
  color: string | null
  sort_order: number
}

export interface Budget {
  id: string
  household_id: string
  year_month: string
  category_id: string
  amount: number
}

export interface Member {
  household_id: string
  user_id: string
  role: 'owner' | 'member'
  display_name: string
}
