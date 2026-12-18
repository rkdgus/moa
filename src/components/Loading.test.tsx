import { render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { AppLoading, LOADING_ICONS, LoadingBar } from './Loading'

test('app loading cycles category icons above a progress bar', () => {
  const { container } = render(<AppLoading />)
  expect(screen.getByRole('status', { name: '불러오는 중' })).toBeInTheDocument()
  const icons = [...container.querySelectorAll('.moa-cycle > span')].map((s) => s.textContent)
  expect(icons).toEqual(LOADING_ICONS)
  expect(icons.length).toBeGreaterThanOrEqual(6)
  expect(container.querySelector('.moa-bar')).not.toBeNull()
})

test('the static loader in index.html shows the same icons, so nothing jumps when React takes over', () => {
  const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8')
  const root = /<div id="root">([\s\S]*?)<\/div>\s*<script/.exec(html)![1]
  const doc = new DOMParser().parseFromString(root, 'text/html')
  expect([...doc.querySelectorAll('.moa-cycle > span')].map((s) => s.textContent)).toEqual(LOADING_ICONS)
})

test('inline loading bar', () => {
  render(<LoadingBar />)
  expect(screen.getByRole('status', { name: '불러오는 중' })).toBeInTheDocument()
})
