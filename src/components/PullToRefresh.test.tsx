import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import PullToRefresh, { PULL_THRESHOLD } from './PullToRefresh'

function pull(target: Element, distance: number) {
  fireEvent.touchStart(target, { touches: [{ clientY: 100 }] })
  fireEvent.touchMove(target, { touches: [{ clientY: 100 + distance }] })
  fireEvent.touchEnd(target, { touches: [] })
}

beforeEach(() => { window.scrollY = 0 })

test('pulling down far enough refreshes and shows a spinner until done', async () => {
  let finish!: () => void
  const onRefresh = vi.fn(() => new Promise<void>((r) => { finish = r }))
  render(<><PullToRefresh onRefresh={onRefresh} minSpinMs={0} /><main data-testid="page" /></>)
  pull(screen.getByTestId('page'), PULL_THRESHOLD * 3)
  expect(onRefresh).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('status', { name: '새로고침 중' })).toBeInTheDocument()
  await act(async () => { finish() })
  await waitFor(() => expect(screen.queryByRole('status', { name: '새로고침 중' })).toBeNull())
})

test('a short pull does not refresh', () => {
  const onRefresh = vi.fn(async () => {})
  render(<><PullToRefresh onRefresh={onRefresh} /><main data-testid="page" /></>)
  pull(screen.getByTestId('page'), 20)
  expect(onRefresh).not.toHaveBeenCalled()
})

test('does nothing when the page is scrolled down', () => {
  window.scrollY = 300
  const onRefresh = vi.fn(async () => {})
  render(<><PullToRefresh onRefresh={onRefresh} /><main data-testid="page" /></>)
  pull(screen.getByTestId('page'), PULL_THRESHOLD * 3)
  expect(onRefresh).not.toHaveBeenCalled()
})

test('does nothing inside an open sheet', () => {
  const onRefresh = vi.fn(async () => {})
  render(<><PullToRefresh onRefresh={onRefresh} /><div className="fixed inset-0"><div role="dialog" data-testid="sheet" /></div></>)
  pull(screen.getByTestId('sheet'), PULL_THRESHOLD * 3)
  expect(onRefresh).not.toHaveBeenCalled()
})
