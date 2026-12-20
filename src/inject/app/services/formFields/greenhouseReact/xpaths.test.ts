import { describe, expect, it } from 'vitest';
import { getElements } from '@src/shared/utils/getElements';
import { findApplicationContainer } from './index';
import { xpaths } from './xpaths';
import { xpaths as classicXpaths } from '../greenhouse/xpaths';

const palletLikeForm = `
  <form id="application-form" class="application--form">
    <div class="application--questions">
      <div class="field-wrapper">
        <div class="text-input-wrapper">
          <div class="input-wrapper input-wrapper--outside-label">
            <label id="first_name-label" for="first_name" class="label label--outside-label">First Name</label>
            <input id="first_name" class="input input--outside-label input__single-line" type="text" />
          </div>
        </div>
      </div>
      <div class="field-wrapper">
        <div class="text-input-wrapper">
          <div class="input-wrapper input-wrapper--outside-label">
            <label id="email-label" for="email" class="label label--outside-label">Email</label>
            <input id="email" class="input input--outside-label input__single-line" type="email" />
          </div>
        </div>
      </div>
      <div class="field-wrapper">
        <div class="text-input-wrapper">
          <div class="input-wrapper input-wrapper--outside-label">
            <label id="phone-label" for="phone" class="label label--outside-label">Phone *</label>
            <input id="phone" class="input input--outside-label input__single-line" type="tel" />
          </div>
        </div>
      </div>
    </div>
  </form>
`;

describe('Greenhouse React field discovery', () => {
  it('finds Pallet-style outside-label text inputs and the application form', () => {
    document.body.innerHTML = palletLikeForm;

    expect(findApplicationContainer(document)).toBeTruthy();
    const fields = getElements(document, xpaths.TEXT_INPUT);
    expect(fields).toHaveLength(3);
    expect(fields[0].querySelector('#first_name')).toBeTruthy();
  });

  it('matches Pallet phone and email inputs that are not type=text', () => {
    document.body.innerHTML = palletLikeForm;

    const fields = getElements(document, xpaths.TEXT_INPUT);
    expect(fields.some((field) => field.querySelector('#phone'))).toBe(true);
    expect(fields.some((field) => field.querySelector('#email'))).toBe(true);
  });
});

describe('classic Greenhouse field discovery', () => {
  it('matches text, tel, and email inputs', () => {
    document.body.innerHTML = `
      <div id="application">
        <div class="field"><input id="first_name" type="text" /></div>
        <div class="field"><input id="email" type="email" /></div>
        <div class="field"><label>Phone<input id="phone" type="tel" /></label></div>
      </div>
    `;

    const fields = getElements(document, classicXpaths.TEXT_FIELD);
    expect(fields).toHaveLength(3);
  });
});
