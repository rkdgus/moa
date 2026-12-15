import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import type { Category, TxType } from '../lib/types'
import { useHousehold } from '../app/HouseholdContext'

export async function listCategories(householdId: string): Promise<Category[]> {
  const { data, error } = await supabase
    .from('categories')
    .select('id, household_id, name, type, icon, color, sort_order')
    .eq('household_id', householdId)
    .order('sort_order')
    .order('name')
  if (error) throw new Error(error.message)
  return (data ?? []) as Category[]
}

export function useCategories() {
  const { householdId } = useHousehold()
  return useQuery({ queryKey: ['categories', householdId], queryFn: () => listCategories(householdId) })
}

export async function createCategory(householdId: string, name: string, type: TxType, icon: string | null): Promise<void> {
  const { error } = await supabase.from('categories').insert({ household_id: householdId, name, type, icon, sort_order: 100 })
  if (error) throw new Error(error.message)
}

export async function updateCategory(id: string, patch: Partial<Pick<Category, 'name' | 'icon' | 'sort_order'>>): Promise<void> {
  const { error } = await supabase.from('categories').update(patch).eq('id', id)
  if (error) throw new Error(error.message)
}

export async function deleteCategory(id: string): Promise<void> {
  const { error } = await supabase.from('categories').delete().eq('id', id)
  if (error) throw new Error(error.message)
}
