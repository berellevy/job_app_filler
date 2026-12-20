import { describe, expect, it } from 'vitest';
import { getElements } from '@src/shared/utils/getElements';
import { findApplicationContainer } from './index';
import { xpaths } from './xpaths';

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
    </div>
  </form>
`;

describe('Greenhouse React field discovery', () => {
  it('finds Pallet-style outside-label text inputs and the application form', () => {
    document.body.innerHTML = palletLikeForm;

    expect(findApplicationContainer(document)).toBeTruthy();
    const fields = getElements(document, xpaths.TEXT_INPUT);
    expect(fields).toHaveLength(1);
    expect(fields[0].querySelector('#first_name')).toBeTruthy();
  });
});
