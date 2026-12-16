import { render, screen } from '@testing-library/react'
import CategoryIcon from './CategoryIcon'
import { Button, Field, Tile } from './ui'

test('category icon cycles five pastel tones by index and shows the emoji', () => {
  const { rerender } = render(<CategoryIcon icon="🍚" index={0} />)
  expect(screen.getByText('🍚').closest('[data-tone]')).toHaveAttribute('data-tone', 'peach')
  rerender(<CategoryIcon icon="☕" index={1} />)
  expect(screen.getByText('☕').closest('[data-tone]')).toHaveAttribute('data-tone', 'mint')
  rerender(<CategoryIcon icon="🚌" index={5} />)
  expect(screen.getByText('🚌').closest('[data-tone]')).toHaveAttribute('data-tone', 'peach')
})

test('category without icon shows a dot', () => {
  render(<CategoryIcon icon={null} index={2} />)
  expect(screen.getByText('•')).toBeInTheDocument()
})

test('ink tile uses dark background with light text', () => {
  render(<Tile tone="ink">쓴 돈</Tile>)
  expect(screen.getByText('쓴 돈')).toHaveClass('bg-ink', 'text-cream')
})

test('ghost button and field drop white when another background is given', () => {
  render(<><Button variant="ghost" className="bg-cream">초대</Button><Field label="비번" className="bg-cream" /></>)
  expect(screen.getByRole('button', { name: '초대' }).className).not.toContain('bg-white')
  expect(screen.getByLabelText('비번').className).not.toContain('bg-white')
})
