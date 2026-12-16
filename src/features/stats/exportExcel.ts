import { listTransactionsBetween } from '../../data/transactions'
import { listBudgets } from '../../data/budgets'
import { shiftMonth, toKstDate, type YearMonth } from '../../lib/month'
import type { Card, Category, Member } from '../../lib/types'
import { isNativeApp, MoaBridge } from '../../native/moaBridge'

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

/** 안드로이드 앱이 옛 버전이라 파일 저장을 못 할 때 */
export class AppUpdateNeeded extends Error {}

export interface ExportInput {
  householdId: string
  householdName: string
  ym: YearMonth
  categories: Category[]
  members: Member[]
  cards: Card[]
}

function toBase64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

export async function saveFile(name: string, bytes: Uint8Array, mimeType: string): Promise<void> {
  if (isNativeApp()) {
    try {
      await MoaBridge.shareFile({ name, base64: toBase64(bytes), mimeType })
    } catch (e) {
      if ((e as { code?: string }).code === 'UNIMPLEMENTED') throw new AppUpdateNeeded()
      throw e
    }
    return
  }
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mimeType }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** 최근 12개월 내역과 이번 달 예산을 받아 통계 엑셀을 만들고 저장(앱은 공유 창)한다 */
export async function exportStatsExcel(input: ExportInput): Promise<void> {
  const [{ buildStatsWorkbook, statsFileName, TREND_MONTHS }, { writeXlsx }] = await Promise.all([
    import('../../lib/report'),
    import('../../lib/xlsx'),
  ])
  const [txs, budgets] = await Promise.all([
    listTransactionsBetween(input.householdId, shiftMonth(input.ym, -(TREND_MONTHS - 1)), input.ym),
    listBudgets(input.householdId, input.ym),
  ])
  const sheets = buildStatsWorkbook({
    ym: input.ym, householdName: input.householdName, today: toKstDate(new Date().toISOString()),
    txs, budgets, categories: input.categories, members: input.members, cards: input.cards,
  })
  await saveFile(statsFileName(input.ym), writeXlsx(sheets), XLSX_MIME)
}
