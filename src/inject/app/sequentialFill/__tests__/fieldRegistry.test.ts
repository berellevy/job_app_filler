import { afterEach, describe, expect, it } from 'vitest'
import {
  clearFormFieldRegistry,
  collectRegisteredFillableFields,
  registerFormField,
} from '../fieldRegistry'
import { resetDom } from './helpers'

afterEach(() => {
  clearFormFieldRegistry()
  resetDom()
})

function registerVisibleField(options: {
  uuid: string
  hiddenStyle?: Partial<CSSStyleDeclaration>
}): HTMLElement {
  const element = document.createElement('div')
  const input = document.createElement('input')
  input.id = options.uuid
  element.appendChild(input)
  document.body.appendChild(element)
  element.getBoundingClientRect = () =>
    ({
      top: 0,
      left: 0,
      bottom: 20,
      right: 100,
      width: 100,
      height: 20,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect
  if (options.hiddenStyle) {
    Object.assign(element.style, options.hiddenStyle)
  }
  registerFormField({
    uuid: options.uuid,
    element,
    fieldName: options.uuid,
    fieldType: 'TextInput',
    error: null,
    fill: async () => undefined,
    answer: async () => [],
    currentValue: () => '',
    isFilled: () => false,
  })
  return element
}

describe('fieldRegistry visibility', () => {
  it('filters display:none and visibility:hidden fields', () => {
    registerVisibleField({ uuid: 'visible' })
    registerVisibleField({ uuid: 'display-none', hiddenStyle: { display: 'none' } })
    registerVisibleField({ uuid: 'visibility-hidden', hiddenStyle: { visibility: 'hidden' } })

    expect(collectRegisteredFillableFields().map((field) => field.id)).toEqual(['visible'])
  })

  it('keeps fade-in fields with opacity 0 when they can still receive pointer events', () => {
    registerVisibleField({ uuid: 'fade-in', hiddenStyle: { opacity: '0' } })
    expect(collectRegisteredFillableFields().map((field) => field.id)).toEqual(['fade-in'])
  })

  it('treats opacity 0 as hidden only when pointer events are disabled', () => {
    registerVisibleField({
      uuid: 'inert',
      hiddenStyle: { opacity: '0', pointerEvents: 'none' },
    })
    expect(collectRegisteredFillableFields()).toEqual([])
  })

  it('disambiguates repeated unlabeled fields that share a label and lack id/name', () => {
    const makeField = (uuid: string, top: number) => {
      const element = document.createElement('div')
      const input = document.createElement('input')
      element.appendChild(input)
      document.body.appendChild(element)
      element.getBoundingClientRect = () =>
        ({
          top,
          left: 0,
          bottom: top + 20,
          right: 100,
          width: 100,
          height: 20,
          x: 0,
          y: top,
          toJSON: () => ({}),
        }) as DOMRect
      registerFormField({
        uuid,
        element,
        fieldName: 'Company',
        fieldType: 'TextInput',
        section: 'Work Experience',
        error: null,
        fill: async () => undefined,
        answer: async () => [],
        currentValue: () => '',
        isFilled: () => false,
      })
    }

    makeField('job-1', 0)
    makeField('job-2', 40)

    const keys = collectRegisteredFillableFields().map((field) => field.stableKey)
    expect(keys[0]).not.toEqual(keys[1])
    expect(keys[0]?.endsWith('|0')).toBe(true)
    expect(keys[1]?.endsWith('|1')).toBe(true)
  })
})
