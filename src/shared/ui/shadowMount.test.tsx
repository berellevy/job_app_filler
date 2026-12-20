import { describe, expect, it } from 'vitest';
import React from 'react';
import { Button } from '@mui/material';
import { waitFor } from '@testing-library/react';
import {
  createShadowHost,
  JAF_HOST_ATTR,
  JAF_WIDGET_CLASS,
  renderInShadow,
} from './shadowMount';

describe('Shadow DOM UI isolation', () => {
  it('creates an isolated host with an open shadow root', () => {
    const mount = createShadowHost();
    document.body.appendChild(mount.host);

    expect(mount.host.classList.contains(JAF_WIDGET_CLASS)).toBe(true);
    expect(mount.host.getAttribute(JAF_HOST_ATTR)).toBe('true');
    expect(mount.shadowRoot).toBeTruthy();
    expect(mount.shadowRoot.mode).toBe('open');
    expect(mount.portalContainer.className).toBe('jaf-portal-root');
    expect(mount.shadowRoot.contains(mount.appContainer)).toBe(true);
    expect(mount.shadowRoot.contains(mount.portalContainer)).toBe(true);

    mount.unmount();
  });

  it('mounts the Emotion cache and portal container inside the shadow root', () => {
    const mount = createShadowHost();
    document.body.appendChild(mount.host);

    expect(mount.cache.key).toBe('jaf');
    expect(mount.shadowRoot.contains(mount.emotionContainer)).toBe(true);
    expect(mount.shadowRoot.contains(mount.portalContainer)).toBe(true);
    expect(mount.emotionContainer.getAttribute('data-jaf-emotion')).toBe(
      'true',
    );
    expect(document.head.contains(mount.emotionContainer)).toBe(false);
    expect(document.body.contains(mount.portalContainer)).toBe(false);

    mount.unmount();
  });

  it('does not leak widget markup into the host page outside the shadow root', async () => {
    const mount = createShadowHost();
    document.body.appendChild(mount.host);
    renderInShadow(mount, <Button data-testid="jaf-fill">Fill</Button>);

    await waitFor(() => {
      expect(
        mount.shadowRoot.querySelector('[data-testid="jaf-fill"]'),
      ).toBeTruthy();
    });

    expect(document.querySelector('[data-testid="jaf-fill"]')).toBeNull();
    expect(mount.host.querySelector('[data-testid="jaf-fill"]')).toBeNull();

    mount.unmount();
  });
});
