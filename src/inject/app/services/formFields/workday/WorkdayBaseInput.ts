import { getElement } from '@src/shared/utils/getElements';
import { BaseFormInput } from '../baseFormInput';

export abstract class WorkdayBaseInput<
  AnswerType = unknown,
> extends BaseFormInput<AnswerType> {
  attachReactApp(app: React.ReactNode, inputContainer: HTMLElement) {
    this.mountWidget(app, (host) => {
      inputContainer.insertBefore(host, inputContainer.lastChild);
    });
  }

  get sectionLabelXpath(): string {
    const primaryXpath = [
      'ancestor::fieldset',
      '/parent::div',
      `[.//*[@job-app-filler='${this.uuid}']]`,
      '[1]',
      '//h4',
    ].join('');

    const secondaryXpath = [
      'ancestor::div[@role="group"][1]',
      `[.//*[@job-app-filler='${this.uuid}']]`,
      '[1]',
      '//h4[@id]',
    ].join('');

    return `(${primaryXpath} | ${secondaryXpath})`;
  }

  get sectionLabelElement(): HTMLElement | null {
    return getElement(this.element, this.sectionLabelXpath);
  }

  public get section(): string {
    return this.sectionLabelElement?.innerText || '';
  }
}
