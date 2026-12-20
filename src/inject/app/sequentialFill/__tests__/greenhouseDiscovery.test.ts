import { describe, expect, it } from 'vitest'
import { getElements } from '@src/shared/utils/getElements'
import { xpaths } from '../../services/formFields/greenhouseReact/xpaths'

describe('greenhouseReact text input discovery', () => {
  it('matches text, tel, and email inputs such as Phone *', () => {
    document.body.innerHTML = `
      <div class="application--container">
        <div class="text-input-wrapper"><input id="first_name" type="text" /></div>
        <div class="text-input-wrapper"><input id="email" type="email" /></div>
        <div class="text-input-wrapper"><input id="phone" type="tel" /></div>
      </div>
    `

    const matches = getElements(document, xpaths.TEXT_INPUT)
    const ids = matches.map((element) => element.querySelector('input')?.id)
    expect(ids).toEqual(['first_name', 'email', 'phone'])
  })
})
