import React, { FC } from 'react';

import { ContextProvider } from './AppContext';

import { BaseFormInput } from './services/formFields/baseFormInput';
import { FieldWidgetButtons } from './FieldWidget/FieldWidgetButtons';
import Logo from '@src/shared/components/Logo';
import { mountReactAppInShadow } from '@src/shared/ui/shadowMount';

const Main: FC = () => {
  return (
    <div className="jaf-widget-row">
      <Logo />
      <FieldWidgetButtons />
    </div>
  );
};

export const App: React.FC<{
  backend: BaseFormInput<any>;
}> = ({ backend }) => {
  return (
    <ContextProvider backend={backend}>
      <Main />
    </ContextProvider>
  );
};

export const attachReactApp = (
  app: React.ReactNode,
  inputContainer: HTMLElement,
) => {
  mountReactAppInShadow(app, (host) => {
    inputContainer.insertAdjacentElement('afterend', host);
  });
};
