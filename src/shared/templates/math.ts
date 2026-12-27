type Token =
  | { type: 'number'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' }

const FUNCTIONS = new Set(['round', 'floor', 'ceil', 'abs', 'min', 'max'])

const tokenize = (input: string): Token[] => {
  const tokens: Token[] = []
  let i = 0
  while (i < input.length) {
    const ch = input[i]
    if (/\s/.test(ch)) {
      i += 1
      continue
    }
    if (/[0-9.]/.test(ch)) {
      let raw = ''
      while (i < input.length && /[0-9.]/.test(input[i])) {
        raw += input[i]
        i += 1
      }
      const value = Number(raw)
      if (!Number.isFinite(value)) {
        throw new Error(`Invalid number "${raw}"`)
      }
      tokens.push({ type: 'number', value })
      continue
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let raw = ''
      while (i < input.length && /[a-zA-Z0-9_]/.test(input[i])) {
        raw += input[i]
        i += 1
      }
      tokens.push({ type: 'ident', value: raw.toLowerCase() })
      continue
    }
    if ('+-*/%'.includes(ch)) {
      tokens.push({ type: 'op', value: ch })
      i += 1
      continue
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' })
      i += 1
      continue
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' })
      i += 1
      continue
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' })
      i += 1
      continue
    }
    throw new Error(`Unexpected character "${ch}"`)
  }
  return tokens
}

class Parser {
  private index = 0
  constructor(private readonly tokens: Token[]) {}

  parse(): number {
    const value = this.parseExpression()
    if (this.index !== this.tokens.length) {
      throw new Error('Unexpected trailing input in expression')
    }
    return value
  }

  private peek(): Token | undefined {
    return this.tokens[this.index]
  }

  private consume(): Token {
    const token = this.tokens[this.index]
    if (!token) {
      throw new Error('Unexpected end of expression')
    }
    this.index += 1
    return token
  }

  private parseExpression(): number {
    let value = this.parseTerm()
    while (this.peek()?.type === 'op' && ['+', '-'].includes((this.peek() as { value: string }).value)) {
      const op = (this.consume() as { value: string }).value
      const rhs = this.parseTerm()
      value = op === '+' ? value + rhs : value - rhs
    }
    return value
  }

  private parseTerm(): number {
    let value = this.parseUnary()
    while (
      this.peek()?.type === 'op' &&
      ['*', '/', '%'].includes((this.peek() as { value: string }).value)
    ) {
      const op = (this.consume() as { value: string }).value
      const rhs = this.parseUnary()
      if ((op === '/' || op === '%') && rhs === 0) {
        throw new Error('Division by zero')
      }
      if (op === '*') value *= rhs
      else if (op === '/') value /= rhs
      else value %= rhs
    }
    return value
  }

  private parseUnary(): number {
    if (this.peek()?.type === 'op' && (this.peek() as { value: string }).value === '+') {
      this.consume()
      return this.parseUnary()
    }
    if (this.peek()?.type === 'op' && (this.peek() as { value: string }).value === '-') {
      this.consume()
      return -this.parseUnary()
    }
    return this.parsePrimary()
  }

  private parsePrimary(): number {
    const token = this.peek()
    if (!token) {
      throw new Error('Unexpected end of expression')
    }
    if (token.type === 'number') {
      this.consume()
      return token.value
    }
    if (token.type === 'ident') {
      this.consume()
      if (!FUNCTIONS.has(token.value)) {
        throw new Error(`Unknown function "${token.value}"`)
      }
      if (this.consume().type !== 'lparen') {
        throw new Error(`Expected "(" after ${token.value}`)
      }
      const args: number[] = []
      if (this.peek()?.type !== 'rparen') {
        args.push(this.parseExpression())
        while (this.peek()?.type === 'comma') {
          this.consume()
          args.push(this.parseExpression())
        }
      }
      if (this.consume().type !== 'rparen') {
        throw new Error(`Expected ")" after ${token.value} arguments`)
      }
      return applyFunction(token.value, args)
    }
    if (token.type === 'lparen') {
      this.consume()
      const value = this.parseExpression()
      if (this.consume().type !== 'rparen') {
        throw new Error('Expected closing parenthesis')
      }
      return value
    }
    throw new Error('Expected a number, function, or parenthesized expression')
  }
}

const applyFunction = (name: string, args: number[]): number => {
  if (name === 'round') {
    if (args.length < 1 || args.length > 2) throw new Error('round expects 1 or 2 arguments')
    const digits = args[1] ?? 0
    const factor = 10 ** digits
    return Math.round(args[0] * factor) / factor
  }
  if (name === 'floor') {
    if (args.length !== 1) throw new Error('floor expects 1 argument')
    return Math.floor(args[0])
  }
  if (name === 'ceil') {
    if (args.length !== 1) throw new Error('ceil expects 1 argument')
    return Math.ceil(args[0])
  }
  if (name === 'abs') {
    if (args.length !== 1) throw new Error('abs expects 1 argument')
    return Math.abs(args[0])
  }
  if (name === 'min') {
    if (args.length < 1) throw new Error('min expects at least 1 argument')
    return Math.min(...args)
  }
  if (args.length < 1) throw new Error('max expects at least 1 argument')
  return Math.max(...args)
}

export const looksLikeMathExpression = (raw: string): boolean => {
  const trimmed = raw.trim()
  if (!trimmed) return false
  if (parseWouldBeDateOrContext(trimmed)) return false
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed) || /^\d{1,2}\/\d{1,2}\/\d{4}/.test(trimmed)) {
    return false
  }
  return /^[-+]?(\d|\.|round|floor|ceil|abs|min|max|\()/i.test(trimmed)
}

const parseWouldBeDateOrContext = (trimmed: string): boolean => {
  const lower = trimmed.toLowerCase()
  return (
    lower === 'today' ||
    lower === 'now' ||
    lower.startsWith('today ') ||
    lower.startsWith('now ') ||
    lower.startsWith('today+') ||
    lower.startsWith('today-') ||
    lower.startsWith('now+') ||
    lower.startsWith('now-') ||
    [
      'company',
      'role',
      'jobtitle',
      'url',
      'domain',
      'pagetitle',
      'fieldlabel',
    ].includes(lower)
  )
}

export const evaluateMathExpression = (raw: string): number => {
  const tokens = tokenize(raw)
  if (tokens.length === 0) {
    throw new Error('Empty math expression')
  }
  return new Parser(tokens).parse()
}

export const formatMathResult = (value: number): string => {
  if (Number.isInteger(value)) {
    return String(value)
  }
  return String(Number(value.toPrecision(12)))
}
