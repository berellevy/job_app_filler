import { describe, expect, it } from 'vitest';
import { CheckboxBoolean } from './CheckboxBoolean';

describe('CheckboxBoolean', () => {
  it('compares the current checked value by calling currentValue()', () => {
    document.body.innerHTML = `
      <fieldset class="checkbox" job-app-filler="test">
        <legend>Are you authorized to work?</legend>
        <div class="checkbox__wrapper">
          <label>Yes<input type="checkbox" /></label>
        </div>
      </fieldset>
    `;
    const fieldset = document.querySelector('fieldset') as HTMLElement;
    const field = Object.create(CheckboxBoolean.prototype) as CheckboxBoolean;
    Object.defineProperty(field, 'element', { value: fieldset });

    expect(typeof field.currentValue).toBe('function');
    expect(field.currentValue()).toBe(false);

    const input = fieldset.querySelector('input') as HTMLInputElement;
    input.checked = true;
    expect(field.currentValue()).toBe(true);
    expect(field.currentValue).not.toBe(true);
  });
});
