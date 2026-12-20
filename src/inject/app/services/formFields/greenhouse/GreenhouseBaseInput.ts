import { BaseFormInput, isRegistered, isVisible } from '../baseFormInput';
import { getElement, getElements } from '@src/shared/utils/getElements';
import { getShallowTextContent } from '@src/inject/utils/dom';

export abstract class GreenhouseBaseInput<
  AnswerType = unknown,
> extends BaseFormInput<AnswerType> {
  abstract inputElement(): HTMLInputElement | null | undefined | void;
  static async autoDiscover(node: Node = document) {
    const elements = getElements(node, this.XPATH);
    elements.forEach((el) => {
      if (isRegistered(el) || !isVisible(el)) {
        return;
      }
      try {
        new (this as unknown as new (element: HTMLElement) => unknown)(el);
      } catch (error) {
        console.warn('JAF failed to register Greenhouse field', error);
      }
    });
  }
  /**
   * needed to display the widget before.
   */
  inputDisplayElement(): HTMLElement | null {
    return (this.inputElement() as HTMLElement | null) ?? null;
  }

  public get fieldName() {
    return getShallowTextContent(this.labelElement) || super.fieldName;
  }

  sectionElement(): HTMLElement | null {
    return getElement(this.element, `ancestor::div[@jaf-section]`);
  }

  get section(): string {
    return this.sectionElement()?.getAttribute('jaf-section') || '';
  }
  /**
   * Attach widget between label and field without wrapping host controls.
   */
  attachReactApp(app: React.ReactNode, _inputContainer: HTMLElement) {
    const displayElement = this.inputDisplayElement();
    const parent = displayElement?.parentElement;
    if (displayElement && parent) {
      this.mountWidget(app, (host) => {
        parent.insertBefore(host, displayElement);
      });
    }
  }
}
