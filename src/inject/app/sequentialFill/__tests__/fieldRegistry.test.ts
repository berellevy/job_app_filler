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
  it('filters display:none, visibility:hidden, and opacity:0 fields', () => {
    registerVisibleField({ uuid: 'visible' })
    registerVisibleField({ uuid: 'display-none', hiddenStyle: { display: 'none' } })
    registerVisibleField({ uuid: 'visibility-hidden', hiddenStyle: { visibility: 'hidden' } })
    registerVisibleField({ uuid: 'opacity-zero', hiddenStyle: { opacity: '0' } })

    expect(collectRegisteredFillableFields().map((field) => field.id)).toEqual(['visible'])
  })
})
