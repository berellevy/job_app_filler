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
    const label = this.labelDisplayElement;
    if (!label) {
      this.mountWidget(app, (host) => {
        this.element.insertAdjacentElement('afterbegin', host);
      });
      return;
    }
    this.mountWidget(app, (host) => {
      label.insertAdjacentElement('afterend', host);
    });
  }
}
