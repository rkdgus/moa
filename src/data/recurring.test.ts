import { materializeRecurring, type RecurringDeps, type RecurringRule } from './recurring'

const now = new Date('2026-12-21T06:00:00Z')
const rule = (p: Partial<RecurringRule>): RecurringRule => ({
  id: 'r1', household_id: 'h1', name: '관리비', amount: 150000, category_id: 'c-life', day_of_month: 20,
  payment_method: 'bank', card_id: null, needs_confirm: false, start_ym: '2026-12', active: true, ...p,
})

function mem(rules: RecurringRule[], opts: { done?: Array<[string, string]>; matches?: string[] } = {}) {
  const inserted: Array<Record<string, unknown>> = []
  const deps: RecurringDeps = {
    rules: async () => rules,
    recorded: async () => new Set((opts.done ?? []).map(([id, ym]) => `${id}|${ym}`)),
    alreadyPaid: async (_h, amount, dueIso) => (opts.matches ?? []).includes(`${amount}|${dueIso.slice(0, 10)}`),
    cards: async () => [{ id: 'k1', household_id: 'h1', owner_id: 'u-dad', issuer: 'kb', last4: null, nickname: null }],
    insert: async (rows) => { inserted.push(...rows) },
  }
  return { deps, inserted }
}

test('records a fixed expense once its day has passed', async () => {
  const { deps, inserted } = mem([rule({})])
  expect(await materializeRecurring('h1', 'u-mom', deps, now)).toBe(1)
  expect(inserted).toEqual([expect.objectContaining({
    household_id: 'h1', recurring_id: 'r1', recurring_ym: '2026-12', occurred_at: '2026-12-20T00:00:00.000Z',
    amount: 150000, type: 'expense', category_id: 'c-life', merchant: '관리비', author_id: 'u-mom',
    source: 'recurring', status: 'confirmed', payment_method: 'bank', card_id: null, card_issuer: null,
  })])
})

test('months already recorded and not-yet-due rules are skipped', async () => {
  const { deps, inserted } = mem([rule({ start_ym: '2026-11' }), rule({ id: 'r2', day_of_month: 28 })], { done: [['r1', '2026-11']] })
  await materializeRecurring('h1', 'u-mom', deps, now)
  expect(inserted.map((r) => `${r.recurring_id}|${r.recurring_ym}`)).toEqual(['r1|2026-12'])
})

test('if a card or bank notice already recorded the same amount around that day, it is not added again', async () => {
  const { deps, inserted } = mem([rule({})], { matches: ['150000|2026-12-20'] })
  await materializeRecurring('h1', 'u-mom', deps, now)
  expect(inserted).toEqual([])
})

test('amounts that change every month go to the check list; card payments carry the card', async () => {
  const { deps, inserted } = mem([rule({ needs_confirm: true, payment_method: 'card', card_id: 'k1' })])
  await materializeRecurring('h1', 'u-mom', deps, now)
  expect(inserted[0]).toMatchObject({ status: 'pending', payment_method: 'card', card_id: 'k1', card_issuer: 'kb', author_id: 'u-dad' })
})
