import { describe, expect, it } from 'vitest'
import {
  extractJobDescriptionMarkdown,
  htmlToMarkdown,
} from '../htmlToMarkdown'
import { captureFormFields } from '../captureFormFields'

describe('HTML to Markdown conversion', () => {
  it('converts headings, lists, links, and emphasis', () => {
    const markdown = htmlToMarkdown(`
      <article>
        <h2>About the role</h2>
        <p>Build <strong>reliable</strong> systems with <em>care</em>.</p>
        <ul><li>TypeScript</li><li>React</li></ul>
        <p>See <a href="https://example.com/jobs">the posting</a>.</p>
      </article>
    `)
    expect(markdown).toContain('## About the role')
    expect(markdown).toContain('**reliable**')
    expect(markdown).toContain('*care*')
    expect(markdown).toContain('- TypeScript')
    expect(markdown).toContain('[the posting](https://example.com/jobs)')
  })

  it('strips scripts, styles, nav, hidden nodes, and injected jaf UI', () => {
    document.body.innerHTML = `
      <nav>Site nav</nav>
      <main>
        <h1>Role</h1>
        <p>Visible description text that is definitely long enough to count as a job description region.</p>
        <script>alert('nope')</script>
        <style>.x{color:red}</style>
        <div hidden>secret</div>
        <div class="jaf-widget">Fill Save More</div>
        <p class="jaf-banner">extension chrome</p>
      </main>
      <footer>Footer</footer>
    `
    const markdown = extractJobDescriptionMarkdown(document)
    expect(markdown).toContain('Visible description text')
    expect(markdown).not.toContain('alert')
    expect(markdown).not.toContain('Site nav')
    expect(markdown).not.toContain('Footer')
    expect(markdown).not.toContain('secret')
    expect(markdown).not.toContain('Fill Save More')
    expect(markdown).not.toContain('extension chrome')
  })

  it('captures form questions while ignoring jaf widgets', () => {
    document.body.innerHTML = `
      <form>
        <label for="email">Email</label>
        <input id="email" name="email" value="ada@example.com" />
        <label for="notes">Notes</label>
        <textarea id="notes"></textarea>
        <div class="jaf-widget"><input id="jaf-ignore" value="nope" /></div>
      </form>
    `
    const fields = captureFormFields(document)
    expect(fields.some((field) => field.questionLabel === 'Email')).toBe(true)
    expect(fields.find((field) => field.fieldKey === 'email')?.filledValue).toBe(
      'ada@example.com'
    )
    expect(fields.find((field) => field.fieldKey === 'notes')?.status).toBe(
      'unmatched'
    )
    expect(fields.some((field) => field.fieldKey === 'jaf-ignore')).toBe(false)
  })

  it('excludes cookie and privacy-consent banners from job snapshots', () => {
    document.body.innerHTML = `
      <main>
        <h1>Role</h1>
        <p>Visible description text that is definitely long enough to count as a job description region.</p>
        <div class="cc-window">Cookie consent</div>
        <div class="cookie-banner">We use cookies</div>
        <div id="cookie-notice">Cookie notice</div>
        <div aria-label="Cookie settings">Cookie settings</div>
        <div class="privacy-notice">🍪 Dismiss Privacy Notice</div>
      </main>
    `
    const markdown = extractJobDescriptionMarkdown(document)
    expect(markdown).toContain('Visible description text')
    expect(markdown).not.toContain('Cookie consent')
    expect(markdown).not.toContain('We use cookies')
    expect(markdown).not.toContain('Cookie notice')
    expect(markdown).not.toContain('Cookie settings')
    expect(markdown).not.toContain('Dismiss Privacy Notice')
  })
})
