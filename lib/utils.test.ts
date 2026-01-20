/**
 * @jest-environment node
 */
import { cn } from './utils'

describe('cn', () => {
  it('should merge class names', () => {
    const result = cn('class1', 'class2')
    expect(result).toContain('class1')
    expect(result).toContain('class2')
  })

  it('should handle conditional classes', () => {
    const result = cn('base', false && 'conditional', 'other')
    expect(result).toContain('base')
    expect(result).toContain('other')
  })

  it('should handle undefined and null', () => {
    const result = cn('base', undefined, null, 'other')
    expect(result).toContain('base')
    expect(result).toContain('other')
  })

  it('should merge tailwind classes correctly', () => {
    // Test that twMerge is working - later classes override earlier ones
    const result = cn('px-2', 'px-4')
    expect(result).toBe('px-4')
  })
})
