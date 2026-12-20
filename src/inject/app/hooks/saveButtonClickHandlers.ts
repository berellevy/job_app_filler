import { Answer } from '@src/shared/utils/types';
import { AppContextType } from '../AppContext';
import { contentScriptAPI } from '../services/contentScriptApi';

export interface SaveButtonClickHndler {
  (
    newAnswer: Answer,
    context: Pick<
      AppContextType,
      'moreInfoPopper' | 'init' | 'editableAnswerState' | 'backend'
    >,
  ): void | Promise<void>;
}

const basic: SaveButtonClickHndler = async (newAnswer, { init }) => {
  const resp = await contentScriptAPI.send('addAnswer', newAnswer);
  if (resp.ok) {
    await init();
  }
};

const withNotice: SaveButtonClickHndler = async (
  newAnswer,
  { moreInfoPopper },
) => {
  moreInfoPopper.open();
};

export const saveButtonClickHandlers = {
  basic,
  withNotice,
};
