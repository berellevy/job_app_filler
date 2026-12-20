import { useState } from 'react';
import { sleep } from '@src/shared/utils/async';
import { Answer, FieldPath } from '@src/shared/utils/types';
import { BaseFormInput } from '../services/formFields/baseFormInput';
import { contentScriptAPI } from '../services/contentScriptApi';

export type EditableAnswerState = {
  answers: EditableAnswer[];
  initAnswer: (
    originalAnswer: Answer & { id?: number | string },
    isNew?: boolean,
    editable?: boolean,
  ) => EditableAnswer;
  init: () => Promise<void>;
  setEditable: (id: number, editable: boolean) => void;
  cancelEdit: (id: number) => void;
  setEditedPath: (id: number, key: keyof FieldPath, value: string) => void;
  setEditedValue: (id: number, value: any) => void;
  editedPathMatchesExistingPath: boolean;
  saveAnswer: (id: number) => Promise<void>;
  addNewAnswer: (path: FieldPath, value: any) => void;
  deleteAnswer: (id: number) => Promise<void>;
};

export type EditableAnswer = {
  originalAnswer: Answer;
  editedAnswer: {
    value: any;
    path: FieldPath;
  };
  editable: boolean;
  isNew: boolean;
  error?: string | null;
  id: number;
};

let newAnswerKeyCounter = -1;

const emptyPath = (): FieldPath => ({
  section: '',
  fieldType: '',
  fieldName: '',
});

export const useEditableAnswerState = (
  backend: BaseFormInput<any>,
): EditableAnswerState => {
  const [answers, setAnswers] = useState<EditableAnswer[]>([]);
  const [editedPathMatchesExistingPath] = useState<boolean>(false);

  const tempErrorMessage = (
    id: number,
    errorMessage: string | null,
    timeout: number = 1000,
  ) => {
    setAnswers((current) =>
      current.map((answer) =>
        answer.id === id ? { ...answer, error: errorMessage } : answer,
      ),
    );
    if (errorMessage) {
      sleep(timeout).then(() => tempErrorMessage(id, null));
    }
  };
  void tempErrorMessage;

  const initAnswer: EditableAnswerState['initAnswer'] = (
    originalAnswer,
    isNew = false,
    editable = false,
  ) => {
    const id = isNew
      ? newAnswerKeyCounter--
      : Number(originalAnswer.id ?? newAnswerKeyCounter--);
    return {
      id,
      originalAnswer,
      editedAnswer: {
        value: backend.answerValue.init(originalAnswer.answer),
        path: { ...(originalAnswer.path ?? emptyPath()) },
      },
      editable,
      isNew,
    };
  };

  const init: EditableAnswerState['init'] = async () => {
    const originalAnswers = await backend.answer();
    const editableAnswers = originalAnswers.map<EditableAnswer>((answer) =>
      initAnswer(answer),
    );
    setAnswers(editableAnswers);
  };

  const addNewAnswer: EditableAnswerState['addNewAnswer'] = (path, value) => {
    setAnswers((current) => {
      const newAnswer = initAnswer({ path, answer: value }, true, true);
      return [...current, newAnswer];
    });
  };

  const setEditable: EditableAnswerState['setEditable'] = (id, editable) => {
    setAnswers((current) =>
      current.map((answer) =>
        answer.id === id ? { ...answer, editable } : answer,
      ),
    );
  };

  const cancelEdit: EditableAnswerState['cancelEdit'] = (id) => {
    setAnswers((current) =>
      current
        .map((answer) => {
          if (answer.id === id) {
            if (answer.isNew) {
              return null;
            }
            return initAnswer(answer.originalAnswer);
          }
          return answer;
        })
        .filter((answer): answer is EditableAnswer => answer !== null),
    );
  };

  const setEditedPath: EditableAnswerState['setEditedPath'] = (
    id,
    key,
    value,
  ) => {
    setAnswers((current) =>
      current.map((answer) => {
        if (answer.id === id) {
          return {
            ...answer,
            editedAnswer: {
              ...answer.editedAnswer,
              path: { ...answer.editedAnswer.path, [key]: value },
            },
          };
        }
        return answer;
      }),
    );
  };

  const setEditedValue: EditableAnswerState['setEditedValue'] = (
    id,
    newValue,
  ) => {
    setAnswers((current) =>
      current.map((answer) =>
        answer.id === id
          ? {
              ...answer,
              editedAnswer: { ...answer.editedAnswer, value: newValue },
            }
          : answer,
      ),
    );
  };

  const saveAnswer: EditableAnswerState['saveAnswer'] = async (id) => {
    const currentAnswer = answers.find((a) => a.id === id);
    if (!currentAnswer) {
      return;
    }
    const { editedAnswer, isNew } = currentAnswer;
    const answerForSave = {
      answer: backend.answerValue.prepForSave(editedAnswer.value),
      path: editedAnswer.path,
    };
    const method = isNew ? 'addAnswer' : 'updateAnswer';
    const answer = isNew ? { ...answerForSave } : { ...answerForSave, id };
    const resp = await contentScriptAPI.send<Answer>(method, answer);
    if (resp.ok && resp.data) {
      const newAnswer = initAnswer(resp.data);
      setAnswers((current) => {
        let updatedAnswers = [...current];
        const existingIndex = current.findIndex(
          (item) => item.id === newAnswer.id,
        );
        if (existingIndex === -1) {
          updatedAnswers.push(newAnswer);
        } else {
          updatedAnswers[existingIndex] = newAnswer;
        }
        if (isNew) {
          updatedAnswers = updatedAnswers.filter((a) => a.id !== id);
        }
        return updatedAnswers;
      });
    }
  };

  const deleteAnswer: EditableAnswerState['deleteAnswer'] = async (id) => {
    const resp = await contentScriptAPI.send('deleteAnswer', id);
    if (resp.ok && resp.data) {
      setAnswers((current) => current.filter((answer) => answer.id !== id));
    }
  };

  return {
    answers,
    cancelEdit,
    init,
    initAnswer,
    setEditable,
    setEditedPath,
    setEditedValue,
    editedPathMatchesExistingPath,
    saveAnswer,
    addNewAnswer,
    deleteAnswer,
  };
};
