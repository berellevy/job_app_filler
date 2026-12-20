import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Box,
  Container,
  Snackbar,
  SnackbarCloseReason,
  ThemeProvider,
} from '@mui/material'
import { theme } from '@src/shared/utils/react'
import { LogoTitleBar } from '@src/shared/components/LogoTitleBar'
import { ApplicationHistoryApp } from '@src/popup/components/ApplicationHistory/ApplicationHistoryApp'

const rootel = document.createElement('div')
document.body.appendChild(rootel)

const HistoryPage: React.FC = () => {
  const [snackbarOpen, setSnackbarOpen] = useState(false)
  const [snackbarMessage, setSnackbarMessage] = useState('')

  const handleCloseSnackbar = (
    _event: React.SyntheticEvent | Event,
    _reason?: SnackbarCloseReason
  ) => {
    setSnackbarOpen(false)
  }

  return (
    <ThemeProvider theme={theme}>
      <LogoTitleBar>Application History</LogoTitleBar>
      <Container sx={{ my: 3, maxWidth: 960 }}>
        <Box>
          <ApplicationHistoryApp
            onCopied={(message) => {
              setSnackbarMessage(message)
              setSnackbarOpen(true)
            }}
          />
        </Box>
      </Container>
      <Snackbar
        open={snackbarOpen}
        autoHideDuration={2000}
        onClose={handleCloseSnackbar}
        message={snackbarMessage}
      />
    </ThemeProvider>
  )
}

createRoot(rootel).render(<HistoryPage />)
