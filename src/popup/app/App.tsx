import React, { FC, useEffect, useState } from 'react';
import './popup.css';
import {
  Box,
  Button,
  Container,
  Divider,
  IconButton,
  Snackbar,
  SnackbarCloseReason,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';

import { ThemeProvider } from '@emotion/react';
import { theme } from '@src/shared/utils/react';
import {
  ContentCopyIcon,
  GitHubIcon,
  OpenInNewIcon,
} from '@src/shared/utils/icons';
import { LogoTitleBar } from '@src/shared/components/LogoTitleBar';
import { JafPageStatus } from '@src/shared/ui/status';

const EMAIL_ADDRESS = 'berellevy+chromeextensions@gmail.com';

export const App: FC = () => {
  const [snackbarOpen, setSnackbarOpen] = useState<boolean>(false);
  const [snackbarMessage, setSnackbarMessage] = useState<string>('');
  const [pageStatus, setPageStatus] = useState<string>(
    'Checking this tab for a supported job application form…',
  );

  const handleCloseSnackbar = (
    _event: React.SyntheticEvent | Event,
    _reason?: SnackbarCloseReason,
  ) => {
    setSnackbarOpen(false);
  };

  useEffect(() => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tabId = tabs[0]?.id;
      if (!tabId) {
        setPageStatus(
          'Open a Workday or Greenhouse application to use Job App Filler.',
        );
        return;
      }
      chrome.tabs.sendMessage(tabId, { type: 'GET_JAF_STATUS' }, (response) => {
        if (chrome.runtime.lastError || !response) {
          setPageStatus(
            'Job App Filler is not active on this tab. Reload a Workday or Greenhouse application page, including embedded Greenhouse forms.',
          );
          return;
        }
        const status = response as JafPageStatus;
        setPageStatus(status.message);
      });
    });
  }, []);

  return (
    <ThemeProvider theme={theme}>
      <Box pb={'1em'}>
        <LogoTitleBar>Job App Filler</LogoTitleBar>
      </Box>
      <Box component={'main'}>
        <Container sx={{ my: 2 }}>
          <Typography variant="h6" sx={{ mb: 1 }}>
            The Best Autofill Since Sliced Bread.
          </Typography>
          <Typography variant="body2" sx={{ mb: 2 }}>
            {pageStatus}
          </Typography>
          <Stack direction={'row'} spacing={1}>
            <Button
              variant="outlined"
              onClick={() => {
                chrome.tabs.query(
                  { active: true, currentWindow: true },
                  (tabs) => {
                    const tabId = tabs[0]?.id;
                    if (!tabId) {
                      setSnackbarMessage(
                        'Open a supported job application page first.',
                      );
                      setSnackbarOpen(true);
                      return;
                    }
                    chrome.tabs
                      .sendMessage(tabId, {
                        type: 'SHOW_WHATS_NEW',
                      })
                      .catch(() => {
                        setSnackbarMessage(
                          'Open a Workday or Greenhouse application page first.',
                        );
                        setSnackbarOpen(true);
                      });
                  },
                );
              }}
            >
              what&apos;s new?
            </Button>
            <Button
              variant="outlined"
              href="https://youtu.be/JYMATq9siIY"
              target="_blank"
              endIcon={<OpenInNewIcon />}
            >
              Tutorial
            </Button>
          </Stack>
          <Divider sx={{ my: 2 }} />

          <Typography variant="h5" sx={{ mt: 2, mb: 1 }}>
            Features
          </Typography>
          <Typography mb={1}>Works. Well.</Typography>
          <Typography mb={1}>Completely free, No login required.</Typography>
          <Typography mb={1}>
            Your data is stored locally, on your browser and isn&apos;t sent{' '}
            <em>anywhere</em>.
          </Typography>
          <Divider sx={{ my: 2 }} />
          <Box my={1}>
            <Button
              target="_blank"
              href="https://github.com/berellevy/job_app_filler"
              startIcon={<GitHubIcon />}
              variant="outlined"
            >
              Contribute
            </Button>
          </Box>
          <Box sx={{ mt: 2 }}>
            <Tooltip title={EMAIL_ADDRESS}>
              <Button
                href={'mailto:' + EMAIL_ADDRESS}
                size="small"
                variant="text"
                target="_blank"
              >
                Contact
              </Button>
            </Tooltip>
            <Tooltip title="Copy email address">
              <IconButton
                size={'small'}
                onClick={() => {
                  navigator.clipboard.writeText(EMAIL_ADDRESS);
                  setSnackbarMessage('Copied.');
                  setSnackbarOpen(true);
                }}
              >
                <ContentCopyIcon />
              </IconButton>
            </Tooltip>
          </Box>
        </Container>
        <Snackbar
          open={snackbarOpen}
          autoHideDuration={2000}
          onClose={handleCloseSnackbar}
          message={snackbarMessage}
        />
      </Box>
    </ThemeProvider>
  );
};
