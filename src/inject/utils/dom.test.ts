import { describe, expect, it } from 'vitest';
import {
  getFirstTextNodeContent,
  getShallowTextContent,
  mutationTouchesOnlyJafUi,
} from './dom';

describe('Greenhouse label extraction', () => {
  it('reads only shallow label text and ignores nested answers and JAF widgets', () => {
    const label = document.createElement('label');
    label.append('First Name');
    const nested = document.createElement('span');
    nested.textContent = 'should not be included at depth 0';
    label.appendChild(nested);
    const widget = document.createElement('div');
    widget.className = 'jaf-widget';
    widget.textContent = 'jaf';
    label.appendChild(widget);

    expect(getShallowTextContent(label)).toBe('First Name');
  });

  it('falls back to the first text node for DEI-style checkbox questions', () => {
    const field = document.createElement('div');
    field.append('Gender');
    const option = document.createElement('label');
    option.textContent = 'Female';
    field.appendChild(option);

    expect(getFirstTextNodeContent(field)).toBe('Gender');
  });

  it('rescans when a late form node is added beside JAF UI', () => {
    const widget = document.createElement('div');
    widget.className = 'jaf-widget';
    const form = document.createElement('form');
    form.id = 'application-form';
    const mutation = {
      addedNodes: [widget, form],
      removedNodes: [],
      target: document.body,
    } as unknown as MutationRecord;

    expect(mutationTouchesOnlyJafUi([mutation])).toBe(false);
  });

  it('ignores mutations that only add JAF widgets', () => {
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
});
