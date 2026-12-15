export type TxType = 'income' | 'expense'
export type TxStatus = 'pending' | 'confirmed'
export type TxSource = 'manual' | 'notification' | 'excel'

export interface Transaction {
  id: string
  household_id: string
  occurred_at: string
  amount: number
  type: TxType
  category_id: string | null
  memo: string | null
  merchant: string | null
  author_id: string | null
  source: TxSource
  status: TxStatus
  created_at: string
  updated_at: string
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
