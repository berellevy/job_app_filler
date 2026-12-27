import { describe, expect, it } from 'vitest'
import {
  datePartsArray,
  evaluateMathExpression,
  resolveDateTemplate,
  resolveLegacyRelativeDate,
  resolveTemplateString,
  toDateParts,
} from './index'
import { extractPageContext } from './context'

const NOW = new Date(2026, 11, 20, 15, 4, 5) // Dec 20, 2026 15:04:05

const context = {
  company: 'Acme',
  role: 'Engineer',
  jobTitle: 'Engineer',
  url: 'https://acme.wd1.myworkdayjobs.com/job/1',
  domain: 'acme.wd1.myworkdayjobs.com',
  pageTitle: 'Engineer at Acme',
  fieldLabel: 'Start Date',
  now: NOW,
}

describe('template engine dates', () => {
  it('resolves {{today}} and relative offsets', () => {
    expect(resolveTemplateString('{{today}}', context).output).toBe('2026-12-20')
    expect(resolveTemplateString('{{today + 14d}}', context).output).toBe(
      '2027-01-03'
    )
    expect(resolveTemplateString('{{today - 7d}}', context).output).toBe(
      '2026-12-13'
    )
    expect(resolveTemplateString('{{today + 2w}}', context).output).toBe(
      '2027-01-03'
    )
    expect(resolveTemplateString('{{today + 1m}}', context).output).toBe(
      '2027-01-20'
    )
    expect(resolveTemplateString('{{today + 1y}}', context).output).toBe(
      '2027-12-20'
    )
  })

  it('formats dates with pipes and {{now}}', () => {
    expect(
      resolveTemplateString('{{today | YYYY-MM-DD}}', context).output
    ).toBe('2026-12-20')
    expect(
      resolveTemplateString('{{today + 14d | MM/DD/YYYY}}', context).output
    ).toBe('01/03/2027')
    expect(resolveTemplateString('{{now}}', context).output).toBe(
      '2026-12-20 15:04:05'
    )
  })

  it('returns structured date parts for Workday Month/Day/Year', () => {
    const resolved = resolveDateTemplate('{{today + 14d}}', context)
    expect(resolved).not.toBeNull()
    expect(resolved?.parts).toEqual({ month: '1', day: '3', year: '2027' })
    expect(datePartsArray(resolved!.date, 'MonthDayYear')).toEqual([
      '1',
      '3',
      '2027',
    ])
    expect(datePartsArray(resolved!.date, 'MonthYear')).toEqual(['1', '2027'])
    expect(datePartsArray(resolved!.date, 'Year')).toEqual(['2027'])
  })

  it('keeps legacy relative date value "today" working', () => {
    const date = resolveLegacyRelativeDate('today', NOW)
    expect(date).not.toBeNull()
    expect(toDateParts(date!)).toEqual({
      month: '12',
      day: '20',
      year: '2026',
    })
  })
})

describe('template engine math and context', () => {
  it('evaluates arithmetic and helper functions', () => {
    expect(evaluateMathExpression('150000 * 1.1')).toBeCloseTo(165000)
    expect(resolveTemplateString('{{150000 * 1.1}}', context).output).toBe(
      '165000'
    )
    expect(resolveTemplateString('{{2026 - 2018}}', context).output).toBe('8')
    expect(resolveTemplateString('{{round(145000 * 1.15)}}', context).output).toBe(
      '166750'
    )
    expect(resolveTemplateString('{{min(3, 9, 1)}}', context).output).toBe('1')
    expect(resolveTemplateString('{{max(3, 9, 1)}}', context).output).toBe('9')
    expect(resolveTemplateString('{{abs(-4)}}', context).output).toBe('4')
    expect(resolveTemplateString('{{floor(1.9)}}', context).output).toBe('1')
    expect(resolveTemplateString('{{ceil(1.1)}}', context).output).toBe('2')
    expect(resolveTemplateString('{{(2 + 3) * 4}}', context).output).toBe('20')
    expect(resolveTemplateString('{{10 % 3}}', context).output).toBe('1')
  })

  it('resolves page context variables in mixed strings', () => {
    expect(
      resolveTemplateString(
        'Applying to {{company}} for {{role}} via {{domain}}',
        context
      ).output
    ).toBe('Applying to Acme for Engineer via acme.wd1.myworkdayjobs.com')
    expect(resolveTemplateString('{{jobTitle}}', context).output).toBe('Engineer')
    expect(resolveTemplateString('{{url}}', context).output).toBe(context.url)
    expect(resolveTemplateString('{{pageTitle}}', context).output).toBe(
      context.pageTitle
    )
    expect(resolveTemplateString('{{fieldLabel}}', context).output).toBe(
      'Start Date'
    )
  })

  it('leaves invalid expressions in place and reports errors', () => {
    const result = resolveTemplateString('Value {{not a valid expr}}', context)
    expect(result.output).toBe('Value {{not a valid expr}}')
    expect(result.errors.length).toBe(1)
  })

  it('does not resolve {{ai:}} during deterministic preview', () => {
    const result = resolveTemplateString(
      '{{ai: Write about {{company}}}}',
      context
    )
    expect(result.usedAi).toBe(true)
    expect(result.output).toContain('{{ai:')
  })

  it('leaves plain stored answers unchanged', () => {
    expect(resolveTemplateString('United States', context).output).toBe(
      'United States'
    )
    expect(resolveTemplateString('today', context).output).toBe('today')
  })
})

describe('page context extraction', () => {
  it('extracts Workday company from hostname', () => {
    const doc = {
      title: 'Software Engineer',
      location: {
        href: 'https://acme.wd1.myworkdayjobs.com/en-US/job/1',
        hostname: 'acme.wd1.myworkdayjobs.com',
        pathname: '/en-US/job/1',
      },
      querySelector: () => null,
    } as unknown as Document
    const extracted = extractPageContext(doc, 'Email', doc.location)
    expect(extracted.company).toBe('acme')
    expect(extracted.fieldLabel).toBe('Email')
    expect(extracted.domain).toBe('acme.wd1.myworkdayjobs.com')
  })

  it('title-cases Greenhouse company slugs', () => {
    const doc = {
      title: 'Solutions Engineer',
      location: {
        href: 'https://job-boards.greenhouse.io/faire/jobs/8872787002',
        hostname: 'job-boards.greenhouse.io',
        pathname: '/faire/jobs/8872787002',
      },
      querySelector: () => null,
    } as unknown as Document
    const extracted = extractPageContext(doc, 'LinkedIn Profile', doc.location)
    expect(extracted.company).toBe('Faire')
  })
})
