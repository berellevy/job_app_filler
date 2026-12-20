import React, {
  createContext,
  Dispatch,
  FC,
  ReactNode,
  SetStateAction,
  useContext,
  useEffect,
  useState,
} from 'react';
import { BaseFormInput } from './services/formFields/baseFormInput';
import { EditableAnswerState } from './hooks/useEditableAnswerState';
import { PopperState, usePopperState } from './hooks/usePopperState';

export type FillButtonState = {
  isDisabled: boolean;
  onClick: () => Promise<void>;
  isFilled: boolean;
};

export type SaveButtonState = {
  showSuccessBadge: boolean;
  clickHandler: () => void;
};

export type LocalAnswer = [string, boolean];

export interface AppContextType {
  backend: BaseFormInput<any>;
  refresh: () => Promise<void>;
  init: () => Promise<void>;
  fillButton: FillButtonState;
  saveButton: SaveButtonState;
  deleteAnswer: (id: number) => Promise<void>;
  currentValue: any;
  setCurrentValue: (_: any) => void;
  isFilled: boolean;
  editableAnswer: LocalAnswer[];
  setEditableAnswer: Dispatch<SetStateAction<LocalAnswer[]>>;
  editableAnswerState: EditableAnswerState;
  moreInfoPopper: PopperState;

  fieldNotice: string | null;
  fillError: string | null;
}

export async function runHandleFill(options: {
  fill: () => Promise<void>;
  refresh: () => Promise<void>;
  setDisabled: (disabled: boolean) => void;
  setError: (message: string | null) => void;
}): Promise<void> {
  options.setDisabled(true);
  options.setError(null);
  try {
    await options.fill();
    await options.refresh();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('JAF fill failed', error);
    options.setError(message);
  } finally {
    options.setDisabled(false);
  }
}

const AppContext = createContext<AppContextType | null>(null);

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useAppContext must be used within ContextProvider');
  }
  return context;
};

export const ContextProvider: FC<{
  children: ReactNode;
  backend: BaseFormInput<any>;
}> = ({ children, backend }) => {
  const [currentValue, setCurrentValue] = useState<any>(null);
  const [fillButtonDisabled, setFillButtonDisabled] = useState<boolean>(false);
  const [fillError, setFillError] = useState<string | null>(null);
  const [editableAnswer, setEditableAnswer] = useState<LocalAnswer[]>([]);
  const editableAnswerState: EditableAnswerState =
    backend.editableAnswerHook(backend);
  const fieldNotice = backend.fieldNotice;
  useEffect(() => {
    (async () => {
      await editableAnswerState.init();
      await refresh();
      await handleFill();
    })();
    backend.element.addEventListener(backend.reactMessageEventId, refresh);
    return () => {
      backend.element.removeEventListener(backend.reactMessageEventId, refresh);
    };
  }, []);

  const init = async () => {
    await editableAnswerState.init();
    await refresh();
  };

  const refresh = async () => {
    setCurrentValue(backend.currentValue());
  };

  const isFilled =
    editableAnswerState.answers.length > 0 &&
    backend.isFilled(
      backend.currentValue(),
      backend.answerValue.prepForFill(editableAnswerState.answers),
    );

  const deleteAnswer: AppContextType['deleteAnswer'] = async (id: number) => {
    await backend.deleteAnswer(id);
    await refresh();
  };

  const handleFill = async () => {
    await runHandleFill({
      fill: () => backend.fill(),
      refresh,
      setDisabled: setFillButtonDisabled,
      setError: setFillError,
    });
  };
  const { saveButtonClickHandler } = backend;
  const moreInfoPopper = usePopperState({ init, backend });
  const value: AppContextType = {
    backend,
    refresh,
    init,
    deleteAnswer,
    editableAnswer,
    setEditableAnswer,
    currentValue,
    setCurrentValue,
    isFilled,
    moreInfoPopper,
    editableAnswerState,
    fieldNotice,
    fillError,
    fillButton: {
      isDisabled: fillButtonDisabled,
      onClick: handleFill,
      isFilled: editableAnswerState.answers.length > 0 && isFilled,
    },
    saveButton: {
      showSuccessBadge: editableAnswerState.answers.length > 0,
      clickHandler: () => {
        saveButtonClickHandler(backend.fieldSnapshot, {
          moreInfoPopper,
          init,
          editableAnswerState,
          backend,
        });
      },
    },
  };
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};
