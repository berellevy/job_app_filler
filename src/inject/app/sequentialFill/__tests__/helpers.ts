import { FieldSource, FillableField } from '../types'

export type FakeFieldOptions = {
  id: string
  label?: string
  top?: number
  left?: number
  answers?: unknown[]
  fillImpl?: (field: FakeField) => Promise<void> | void
  error?: string | null
  stableKey?: string
  section?: string
}

export class FakeField implements FillableField {
  id: string
  element: HTMLElement
  label: string
  answers: unknown[]
  value: unknown = ''
  error: string | null
  stableKey?: string
  section?: string
  fillCalls = 0
  private readonly fillImpl?: (field: FakeField) => Promise<void> | void

  constructor(options: FakeFieldOptions) {
    this.id = options.id
    this.label = options.label ?? options.id
    this.answers = options.answers ?? ['saved']
    this.error = options.error ?? null
    this.stableKey = options.stableKey
    this.section = options.section
    this.fillImpl = options.fillImpl
    this.element = document.createElement('div')
    this.element.setAttribute('data-field-id', this.id)
    this.element.textContent = this.label
    document.body.appendChild(this.element)
    const top = options.top ?? 0
    const left = options.left ?? 0
    this.element.getBoundingClientRect = () =>
      ({
        top,
        left,
        bottom: top + 20,
        right: left + 100,
        width: 100,
        height: 20,
        x: left,
        y: top,
        toJSON: () => ({}),
      }) as DOMRect
  }

  async fill(): Promise<void> {
    this.fillCalls += 1
    if (this.fillImpl) {
      await this.fillImpl(this)
      return
    }
    if (this.answers.length > 0) {
      this.value = this.answers[0]
    }
  }

  async getAnswerCount(): Promise<number> {
    return this.answers.length
  }

  async isCurrentlyFilled(): Promise<boolean> {
    return this.answers.length > 0 && this.value === this.answers[0]
  }

  getError(): string | null {
    return this.error
  }

  getCurrentValue(): unknown {
    return this.value
  }
}

export function createMutableSource(fields: FillableField[]): FieldSource & {
  fields: FillableField[]
} {
  const source = {
    fields,
    discover: async () => undefined,
    collect: () => source.fields,
  }
  return source
}

export function resetDom(): void {
  document.body.innerHTML = ''
}
