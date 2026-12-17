import { render, screen } from '@testing-library/react'
import { AppLoading, LoadingBar } from './Loading'

test('app loading shows the icon and a progress bar instead of text', () => {
  const { container } = render(<AppLoading />)
  expect(screen.getByRole('status', { name: '불러오는 중' })).toBeInTheDocument()
  expect(container.querySelector('img')).toHaveAttribute('src', '/icons/icon.svg')
  expect(container.querySelector('.moa-bar')).not.toBeNull()
  expect(container.textContent).toBe('')
})

test('inline loading bar', () => {
  render(<LoadingBar />)
  expect(screen.getByRole('status', { name: '불러오는 중' })).toBeInTheDocument()
})
