import React, { FC } from 'react';

import { Box, Grid } from '@mui/material';
import { ContextProvider } from './AppContext';

import { BaseFormInput } from './services/formFields/baseFormInput';
import { FieldWidgetButtons } from './FieldWidget/FieldWidgetButtons';
import Logo from '@src/shared/components/Logo';
import { mountReactAppInShadow } from '@src/shared/ui/shadowMount';

const Main: FC = () => {
  return (
    <Box my={'4px'}>
      <Grid container spacing={1} alignItems="center">
        <Grid item>
          <Logo />
        </Grid>
        <Grid item>
          <FieldWidgetButtons />
        </Grid>
      </Grid>
    </Box>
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
    inputContainer.insertBefore(host, inputContainer.lastChild);
  });
};
