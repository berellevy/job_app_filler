import { describe, expect, it } from 'vitest'
import { extractJobMetadata } from '../extractMetadata'

function docWith(html: string, title = 'Job'): Document {
  document.title = title
  document.body.innerHTML = html
  return document
}

describe('ATS metadata and posting keys', () => {
  it('extracts Greenhouse Faire React job board URLs', () => {
    const metadata = extractJobMetadata(
      'https://job-boards.greenhouse.io/faire/jobs/8872787002',
      docWith('<h1>Senior Software Engineer</h1><div class="location">Remote</div>')
    )
    expect(metadata.atsType).toBe('greenhouse')
    expect(metadata.companySlug).toBe('faire')
    expect(metadata.externalJobId).toBe('8872787002')
    expect(metadata.postingKey).toBe('greenhouse:faire:8872787002')
    expect(metadata.companyName).toBe('Faire')
    expect(metadata.companySlug).toBe('faire')
    expect(metadata.jobTitle).toContain('Senior Software Engineer')
  })

  it('extracts Greenhouse Pallet React job board URLs', () => {
    const metadata = extractJobMetadata(
      'https://job-boards.greenhouse.io/pallet/jobs/5307647007',
      docWith('<h1>Product Engineer</h1>')
    )
    expect(metadata.postingKey).toBe('greenhouse:pallet:5307647007')
    expect(metadata.companyName).toBe('Pallet')
    expect(metadata.canonicalUrl).toBe(
      'https://job-boards.greenhouse.io/pallet/jobs/5307647007'
    )
  })

  it('extracts classic Greenhouse board URLs', () => {
    const metadata = extractJobMetadata(
      'https://boards.greenhouse.io/faire/jobs/8872787002',
      docWith('<h1>Engineer</h1>')
    )
    expect(metadata.postingKey).toBe('greenhouse:faire:8872787002')
  })

  it('extracts Lever Blinq apply URLs', () => {
    const metadata = extractJobMetadata(
      'https://jobs.lever.co/blinq/5056e8cd-e3d6-49b6-8d6e-0436bebeac3d/apply',
      docWith('<h2>Account Executive</h2>')
    )
    expect(metadata.atsType).toBe('lever')
    expect(metadata.companySlug).toBe('blinq')
    expect(metadata.externalJobId).toBe('5056e8cd-e3d6-49b6-8d6e-0436bebeac3d')
    expect(metadata.postingKey).toBe(
      'lever:blinq:5056e8cd-e3d6-49b6-8d6e-0436bebeac3d'
    )
    expect(metadata.companyName).toBe('Blinq')
  })

  it('strips a redundant Lever company prefix from the job title', () => {
    const metadata = extractJobMetadata(
      'https://jobs.lever.co/blinq/5056e8cd-e3d6-49b6-8d6e-0436bebeac3d/apply',
      docWith('<div class="posting-headline"><h2>Blinq - Account Executive</h2></div>')
    )
    expect(metadata.companyName).toBe('Blinq')
    expect(metadata.jobTitle).toBe('Account Executive')
  })

  it('extracts Ashby job URLs', () => {
    const metadata = extractJobMetadata(
      'https://jobs.ashbyhq.com/merge/fe48ba75-1111-2222-3333-444444444444',
      docWith('<h1>Backend Engineer</h1>')
    )
    expect(metadata.atsType).toBe('ashby')
    expect(metadata.companySlug).toBe('merge')
    expect(metadata.externalJobId).toBe('fe48ba75-1111-2222-3333-444444444444')
    expect(metadata.postingKey).toBe(
      'ashby:merge:fe48ba75-1111-2222-3333-444444444444'
    )
  })

  it('extracts Workday job IDs from posting URLs', () => {
    const metadata = extractJobMetadata(
      'https://shi.wd5.myworkdayjobs.com/en-US/External/job/USA-IL-Chicago/Software-Engineer_JR4187-1',
      docWith(
        '<h1>Software Engineer</h1><div data-automation-id="locations">Chicago</div>'
      )
    )
    expect(metadata.atsType).toBe('workday')
    expect(metadata.companySlug).toBe('shi')
    expect(metadata.externalJobId).toBe('jr4187-1')
    expect(metadata.postingKey).toBe('workday:shi:jr4187-1')
    expect(metadata.location).toBe('Chicago')
  })

  it('extracts SmartRecruiters and Rippling IDs', () => {
    const smart = extractJobMetadata(
      'https://jobs.smartrecruiters.com/AcmeCorp/123456789-staff-engineer',
      docWith('<h1>Staff Engineer</h1>')
    )
    expect(smart.postingKey).toBe('smartrecruiters:acmecorp:123456789')

    const rippling = extractJobMetadata(
      'https://ats.rippling.com/acme/jobs/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      docWith('<h1>Designer</h1>')
    )
    expect(rippling.atsType).toBe('rippling')
    expect(rippling.companySlug).toBe('acme')
    expect(rippling.externalJobId).toBe('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee')
  })

  it('falls back to normalized domain and path for generic sites', () => {
    const metadata = extractJobMetadata(
      'https://www.example.com/careers/platform-engineer?utm_source=li',
      docWith('<h1>Platform Engineer</h1>')
    )
    expect(metadata.atsType).toBe('generic')
    expect(metadata.postingKey).toBe('example.com:/careers/platform-engineer')
  })
})
