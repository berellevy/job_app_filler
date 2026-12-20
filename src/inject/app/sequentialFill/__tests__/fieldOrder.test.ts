import { afterEach, describe, expect, it } from 'vitest'
import { sortFieldsTopToBottom } from '../fieldOrder'
import { FakeField, resetDom } from './helpers'

afterEach(() => {
  resetDom()
})

describe('sortFieldsTopToBottom', () => {
  it('orders fields by visual top, then left', () => {
    const bottom = new FakeField({ id: 'bottom', top: 80, left: 0 })
    const topRight = new FakeField({ id: 'top-right', top: 10, left: 40 })
    const topLeft = new FakeField({ id: 'top-left', top: 10, left: 0 })

    const ordered = sortFieldsTopToBottom([bottom, topRight, topLeft]).map((field) => field.id)
    expect(ordered).toEqual(['top-left', 'top-right', 'bottom'])
  })

  it('treats fields within 8px of the same top as one left-to-right row', () => {
    const phone = new FakeField({ id: 'phone', top: 16, left: 180 })
    const country = new FakeField({ id: 'country', top: 10, left: 0 })
    const nextRow = new FakeField({ id: 'next-row', top: 40, left: 0 })

    const ordered = sortFieldsTopToBottom([phone, nextRow, country]).map((field) => field.id)
    expect(ordered).toEqual(['country', 'phone', 'next-row'])
  })

  it('falls back to DOM order when geometry is identical', () => {
    const first = new FakeField({ id: 'first', top: 0, left: 0 })
    const second = new FakeField({ id: 'second', top: 0, left: 0 })
    const third = new FakeField({ id: 'third', top: 0, left: 0 })

    const ordered = sortFieldsTopToBottom([third, first, second]).map((field) => field.id)
    expect(ordered).toEqual(['first', 'second', 'third'])
  })
})
