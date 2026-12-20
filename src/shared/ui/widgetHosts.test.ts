import { describe, expect, it } from 'vitest';
import {
  createShadowHost,
  JAF_FOR_ATTR,
  pruneOrphanWidgetHosts,
} from './shadowMount';

describe('widget host cleanup', () => {
  it('prunes orphan and duplicate hosts after a React field redraw', () => {
    document.body.innerHTML = `
      <div class="field-wrapper">
        <div class="text-input-wrapper" job-app-filler="field-1">
          <input type="text" />
        </div>
      </div>
    `;
    const field = document.querySelector('.text-input-wrapper') as HTMLElement;
    const first = createShadowHost({ fieldId: 'field-1' });
    field.parentElement?.insertAdjacentElement('afterend', first.host);

    expect(first.host.getAttribute(JAF_FOR_ATTR)).toBe('field-1');

    // Simulate Greenhouse replacing the field node while leaving the old host.
    const replacement = field.cloneNode(true) as HTMLElement;
    replacement.removeAttribute('job-app-filler');
    field.replaceWith(replacement);

    const second = createShadowHost({ fieldId: 'field-2' });
    replacement.setAttribute('job-app-filler', 'field-2');
    replacement.parentElement?.insertAdjacentElement('afterend', second.host);

    expect(document.querySelectorAll('[data-jaf-host]')).toHaveLength(2);

    pruneOrphanWidgetHosts(document);

    const hosts = [...document.querySelectorAll('[data-jaf-host]')];
    expect(hosts).toHaveLength(1);
    expect(hosts[0].getAttribute(JAF_FOR_ATTR)).toBe('field-2');
    expect(document.body.contains(first.host)).toBe(false);
  });
});
