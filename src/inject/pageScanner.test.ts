import { afterEach, describe, expect, it, vi } from 'vitest';
import { startPageScanner } from './pageScanner';
import { mutationTouchesOnlyJafUi } from './utils/dom';

vi.mock('./app/services/formFields/workday', () => ({
  RegisterInputs: vi.fn(async () => undefined),
}));
vi.mock('./app/services/formFields/greenhouse', () => ({
  RegisterInputs: vi.fn(async () => undefined),
}));
vi.mock('./app/services/formFields/greenhouseReact', () => ({
  RegisterInputs: vi.fn(async () => undefined),
}));

describe('late form MutationObserver', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('data-jaf-status');
  });

  it('ignores mutations that only touch JAF UI', () => {
    const widget = document.createElement('div');
    widget.className = 'jaf-widget';
    widget.setAttribute('data-jaf-host', 'true');
    const mutation = {
      addedNodes: [widget],
      removedNodes: [],
      target: document.body,
    } as unknown as MutationRecord;

    expect(mutationTouchesOnlyJafUi([mutation])).toBe(true);
  });

  it('rescans when a Greenhouse form is inserted after load', async () => {
    const { RegisterInputs } =
      await import('./app/services/formFields/greenhouseReact');
    document.body.innerHTML = '<main>Careers</main>';
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { host: 'job-boards.greenhouse.io', pathname: '/pallet/jobs/1' },
    });

    const scanner = startPageScanner();
    await scanner.scan();
    expect(RegisterInputs).toHaveBeenCalled();

    vi.mocked(RegisterInputs).mockClear();
    const form = document.createElement('form');
    form.id = 'application-form';
    form.className = 'application--form';
    form.innerHTML =
      '<div class="text-input-wrapper"><input type="tel" id="phone" /></div>';
    document.body.appendChild(form);

    await vi.waitFor(() => {
      expect(RegisterInputs).toHaveBeenCalled();
    });

    scanner.stop();
  });
});
