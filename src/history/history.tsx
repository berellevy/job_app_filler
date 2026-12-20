import React from 'react'
import { createRoot } from 'react-dom/client'
import { Box, Container, ThemeProvider } from '@mui/material'
import { theme } from '@src/shared/utils/react'
import { LogoTitleBar } from '@src/shared/components/LogoTitleBar'
import { ApplicationHistoryApp } from '@src/popup/components/ApplicationHistory/ApplicationHistoryApp'

const rootel = document.createElement('div')
document.body.appendChild(rootel)

const HistoryPage: React.FC = () => {
  return (
    <ThemeProvider theme={theme}>
      <LogoTitleBar>Application History</LogoTitleBar>
      <Container sx={{ my: 3, maxWidth: 960 }}>
        <Box>
          <ApplicationHistoryApp />
        </Box>
      </Container>
    </ThemeProvider>
  )
}

createRoot(rootel).render(<HistoryPage />)
