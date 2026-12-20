import { BaseFormInput } from '../baseFormInput';
import { getElement } from '@src/shared/utils/getElements';

export abstract class GreenhouseReactBaseInput<
  AnswerType = unknown,
> extends BaseFormInput<AnswerType> {
  get labelDisplayElement(): HTMLElement | null {
    return this.labelElement;
  }
  abstract get labelElement(): HTMLElement | null;

  sectionElement(): HTMLElement | null {
    return getElement(this.element, `ancestor::div[@jaf-section][1]`);
  }

  get section(): string {
    return this.sectionElement()?.getAttribute('jaf-section') || '';
  }
  attachReactApp(app: React.ReactNode, _inputContainer: HTMLElement): void {
    // Keep the widget outside the bordered input so Greenhouse field boxes
    // do not grow around the JAF controls.
    const fieldWrapper = this.element.closest('.field-wrapper') ?? this.element;
    this.mountWidget(app, (host) => {
      fieldWrapper.insertAdjacentElement('afterend', host);
    });
  }
}
