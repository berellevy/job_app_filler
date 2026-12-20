import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CheckboxBoolean } from './CheckboxBoolean';

vi.mock('@src/shared/ui/shadowMount', () => ({
  mountReactAppInShadow: () => ({
    host: document.createElement('div'),
    unmount: () => undefined,
  }),
}));

function mountCheckbox(checked: boolean): HTMLElement {
  document.body.innerHTML = `
    <fieldset class="checkbox">
      <legend>Are you authorized to work?</legend>
      <div class="checkbox__wrapper">
        <label>Yes<input type="checkbox" ${checked ? 'checked' : ''} /></label>
      </div>
    </fieldset>
  `;
  return document.querySelector('fieldset') as HTMLElement;
}

describe('CheckboxBoolean', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('compares the current checked value by calling currentValue()', () => {
    const fieldset = mountCheckbox(false);
    const field = Object.create(CheckboxBoolean.prototype) as CheckboxBoolean;
    Object.defineProperty(field, 'element', { value: fieldset });

    expect(typeof field.currentValue).toBe('function');
    expect(field.currentValue()).toBe(false);

    const input = fieldset.querySelector('input') as HTMLInputElement;
    input.checked = true;
    expect(field.currentValue()).toBe(true);
    expect(field.currentValue).not.toBe(true);
  });

  it('checks the box when the stored answer is true', async () => {
    const fieldset = mountCheckbox(false);
    const field = new CheckboxBoolean(fieldset);
    vi.spyOn(field, 'answer').mockResolvedValue([
      {
        path: field.path,
        answer: true,
      },
    ]);

    await field.fill();

    expect(field.currentValue()).toBe(true);
  });

  it('unchecks the box when the stored answer is false', async () => {
    const fieldset = mountCheckbox(true);
    const field = new CheckboxBoolean(fieldset);
    vi.spyOn(field, 'answer').mockResolvedValue([
      {
        path: field.path,
        answer: false,
      },
    ]);

    await field.fill();

    expect(field.currentValue()).toBe(false);
  });
});
