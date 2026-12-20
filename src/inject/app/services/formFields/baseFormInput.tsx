import React, { FC } from 'react';
import { getElement, getElements } from '@src/shared/utils/getElements';
import { v4 as uuid4 } from 'uuid';
import { Answer, FieldPath } from '@src/shared/utils/types';
import { AnswerValueSingleString } from '../../MoreInfoPopup/AnswerDisplay/AnswerValueDisplay/AnswerValueSingleString';
import stringMatch from '@src/shared/utils/stringMatch';
import { App } from '../../App';
import {
  SaveButtonClickHndler,
  saveButtonClickHandlers,
} from '../../hooks/saveButtonClickHandlers';
import {
  EditableAnswer,
  useEditableAnswerState,
} from '../../hooks/useEditableAnswerState';
import { contentScriptAPI } from '../contentScriptApi';
import { mountReactAppInShadow } from '@src/shared/ui/shadowMount';

export type AnswerValueMethods = {
  displayComponent: FC<{ id: number }>;
  init: (_: any) => any;
  prepForSave: (_: any) => any;
  prepForFill: (answers: EditableAnswer[]) => any[];
};

export function isRegistered(el: HTMLElement): boolean {
  return el.hasAttribute('job-app-filler');
}

export function isVisible(el: HTMLElement): boolean {
  return el.getBoundingClientRect().height > 0;
}

export abstract class BaseFormInput<AnswerType = unknown> {
  public editableAnswerHook = useEditableAnswerState;
  public saveButtonClickHandler: SaveButtonClickHndler =
    saveButtonClickHandlers.basic;
  /** Supports Markdown */
  fieldNotice: string | null = null;
  fieldNoticeLink: {
    url: string;
    display: string;
  } | null = null;

  public get answerValue(): AnswerValueMethods {
    return {
      displayComponent: AnswerValueSingleString,
      init: (answer) => structuredClone(answer),
      prepForSave: (_) => _,
      prepForFill: (answers) => answers.map((a) => a.originalAnswer.answer),
    };
  }

  static XPATH: string;
  element: HTMLElement;
  uuid: string;
  reactMessageEventId: `reactMessage-${string}`;
  fieldType: string = '';
  public error: string | null = null;

  abstract attachReactApp(
    app: React.ReactNode,
    inputContainer: HTMLElement,
  ): void;

  constructor(element: HTMLElement) {
    this.element = element;
    this.uuid = uuid4();
    this.reactMessageEventId = `reactMessage-${this.uuid}`;
    this.element.setAttribute('job-app-filler', this.uuid);
    this.listenForChanges();
    this.attachReactApp(<App backend={this} />, element);
  }

  static async autoDiscover(node: Node = document) {
    const elements = getElements(node, this.XPATH);
    elements.forEach((el) => {
      if (isRegistered(el)) {
        return;
      }
      try {
        // Subclasses are constructed dynamically from discovered nodes.
        new (this as unknown as new (element: HTMLElement) => unknown)(el);
      } catch (error) {
        console.warn('JAF failed to register field', this.XPATH, error);
      }
    });
  }

  abstract listenForChanges(): void;

  triggerReactUpdate() {
    this.element.dispatchEvent(new CustomEvent(this.reactMessageEventId));
  }

  public get page(): string {
    return getElement(document, './/h2')?.innerText || '';
  }

  get labelElement(): HTMLElement | null {
    const XPATH = [
      './/*[self::label or self::legend]',
      "[.//text()[(normalize-space() != '')]]",
    ].join('');
    return getElement(this.element, XPATH);
  }

  public get fieldName(): string {
    return this.labelElement?.innerText?.trim() || '';
  }

  public get section(): string {
    return '';
  }

  public get path(): FieldPath {
    return {
      page: this.page,
      section: this.section,
      fieldType: this.fieldType,
      fieldName: this.fieldName,
    };
  }

  abstract currentValue(): AnswerType | unknown;

  public get fieldSnapshot(): Answer {
    return {
      path: this.path,
      answer: this.currentValue(),
    };
  }

  async save(answer: Answer): Promise<Answer | undefined> {
    const method = answer.id ? 'updateAnswer' : 'addAnswer';
    const response = await contentScriptAPI.send<Answer>(method, answer);
    return response.data;
  }

  async deleteAnswer(id: number): Promise<boolean> {
    const res = await contentScriptAPI.send('deleteAnswer', id);
    return res.ok;
  }

  async answer(path?: FieldPath): Promise<Answer[]> {
    path = path || this.path;
    try {
      const res = await contentScriptAPI.send<Answer[]>('getAnswer', path);
      if (res.ok) {
        return res.data ?? [];
      }
      console.log(res, this.path);
      return [];
    } catch (error) {
      console.warn('JAF answer lookup failed', error);
      return [];
    }
  }

  public clickIsInFormfield(e: PointerEvent) {
    return e.composedPath().includes(this.element);
  }

  public isFilled(current: any, stored: any[]): boolean {
    return stored.some((answer) =>
      stringMatch.exact(String(current ?? ''), String(answer ?? '')),
    );
  }

  abstract fill(): Promise<void>;

  protected mountWidget(
    app: React.ReactNode,
    insertHost: (host: HTMLElement) => void,
  ) {
    mountReactAppInShadow(app, insertHost);
  }
}
