import { describe, expect, it } from 'vitest';
import React from 'react';
import {
  Button,
  Dialog,
  DialogTitle,
  Menu,
  MenuItem,
  Paper,
  Popper,
  Tooltip,
} from '@mui/material';
import { waitFor } from '@testing-library/react';
import Logo from '@src/shared/components/Logo';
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

  it('writes Emotion style tags into the shadow root when a widget and popover render', async () => {
    const mount = createShadowHost();
    document.body.appendChild(mount.host);
    const anchor = document.createElement('button');
    document.body.appendChild(anchor);

    renderInShadow(
      mount,
      <>
        <Button data-testid="jaf-fill">Fill</Button>
        <Popper open anchorEl={anchor} data-testid="jaf-popper">
          <Paper data-testid="jaf-paper">Details</Paper>
        </Popper>
      </>,
    );

    await waitFor(() => {
      expect(
        mount.shadowRoot.querySelector('[data-testid="jaf-fill"]'),
      ).toBeTruthy();
      expect(
        mount.emotionContainer.querySelector('style[data-emotion]'),
      ).toBeTruthy();
    });

    expect(mount.shadowRoot.contains(mount.emotionContainer)).toBe(true);
    expect(
      mount.shadowRoot.querySelectorAll('style[data-emotion]').length,
    ).toBeGreaterThan(0);
    expect(document.head.querySelector('style[data-emotion="jaf"]')).toBeNull();
    expect(
      document.head.contains(
        mount.emotionContainer.querySelector('style[data-emotion]'),
      ),
    ).toBe(false);

    mount.unmount();
    anchor.remove();
  });

  it('keeps the jaf logo compact and horizontal', async () => {
    const mount = createShadowHost();
    document.body.appendChild(mount.host);
    renderInShadow(mount, <Logo />);

    await waitFor(() => {
      expect(mount.shadowRoot.querySelector('.jaf-logo')).toBeTruthy();
    });

    const logo = mount.shadowRoot.querySelector('.jaf-logo') as HTMLElement;
    expect(logo.style.display).toBe('inline-flex');
    expect(logo.style.flexDirection).toBe('row');
    expect(logo.textContent).toBe('jaf');

    mount.unmount();
  });

  it('renders Popper, Dialog, Tooltip, and Menu portals inside the shadow root', async () => {
    const mount = createShadowHost();
    document.body.appendChild(mount.host);
    const anchor = document.createElement('button');
    document.body.appendChild(anchor);

    renderInShadow(
      mount,
      <>
        <Popper open anchorEl={anchor}>
          <Paper data-testid="jaf-popper-paper">Popper</Paper>
        </Popper>
        <Dialog open>
          <DialogTitle>Dialog title</DialogTitle>
        </Dialog>
        <Tooltip open title="Tooltip text">
          <button type="button">Hover</button>
        </Tooltip>
        <Menu open anchorEl={anchor}>
          <MenuItem>Menu item</MenuItem>
        </Menu>
      </>,
    );

    await waitFor(() => {
      expect(
        mount.portalContainer.querySelector('[data-testid="jaf-popper-paper"]'),
      ).toBeTruthy();
      expect(mount.portalContainer.textContent).toContain('Dialog title');
      expect(mount.portalContainer.textContent).toContain('Tooltip text');
      expect(mount.portalContainer.textContent).toContain('Menu item');
    });

    expect(document.body.textContent).not.toContain('Dialog title');
    expect(document.body.textContent).not.toContain('Menu item');
    expect(
      document.body.querySelector('[data-testid="jaf-popper-paper"]'),
    ).toBeNull();

    mount.unmount();
    anchor.remove();
  });
});
