import { afterEach, describe, expect, it } from 'vitest'
import { classifyFillOutcome } from '../fillOutcome'
import { FakeField, resetDom } from './helpers'

afterEach(() => {
  resetDom()
})

describe('classifyFillOutcome', () => {
  it('marks unmatched fields with no saved answer', async () => {
    const field = new FakeField({ id: 'email', answers: [] })
    await expect(classifyFillOutcome(field)).resolves.toEqual({
      status: 'unmatched',
      reason: 'No saved answer',
    })
  })

  it('marks directly filled fields as filled', async () => {
    const field = new FakeField({ id: 'password', answers: ['secret'] })
    await field.fill()
    await expect(classifyFillOutcome(field)).resolves.toEqual({ status: 'filled' })
  })

  it('marks fill failures as error', async () => {
    const field = new FakeField({ id: 'broken', error: 'Could not open dropdown' })
    await expect(classifyFillOutcome(field)).resolves.toEqual({
      status: 'error',
      reason: 'Could not open dropdown',
    })
  })
})
