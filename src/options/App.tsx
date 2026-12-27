import {
  Alert,
  Box,
  Button,
  Container,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material'
import { ThemeProvider } from '@emotion/react'
import React, { FC, useEffect, useMemo, useState } from 'react'
import { theme } from '@src/shared/utils/react'
import { LogoTitleBar } from '@src/shared/components/LogoTitleBar'
import { SavedAnswer } from '@src/contentScript/utils/storage/DataStoreTypes'
import { AnswerManager } from './AnswerManager'
import { MatchInspectorPanel } from './MatchInspectorPanel'
import { AiSettingsPanel } from './AiSettingsPanel'
import { importAnswersJson, loadAnswerStore, loadResumeBio, saveResumeBio } from './storage'
import { buildAnswerExport } from '@src/shared/answers/importExport'
import { EMPTY_TEMPLATE_CONTEXT } from '@src/shared/templates/types'
import { RankedMatch } from '@src/shared/answers/types'

export const App: FC = () => {
  const [tab, setTab] = useState(0)
  const [answers, setAnswers] = useState<SavedAnswer[]>([])
  const [resumeBio, setResumeBio] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [status, setStatus] = useState('')
  const [previewCompany, setPreviewCompany] = useState('Acme')
  const [previewRole, setPreviewRole] = useState('Engineer')

  const refresh = async () => {
    const store = await loadAnswerStore()
    setAnswers(store.getAll())
    setResumeBio(await loadResumeBio())
  }

  useEffect(() => {
    refresh()
  }, [])

  const previewContext = useMemo(
    () => ({
      ...EMPTY_TEMPLATE_CONTEXT,
      company: previewCompany,
      role: previewRole,
      jobTitle: previewRole,
      pageTitle: `${previewRole} at ${previewCompany}`,
      domain: 'example.com',
      url: 'https://example.com/job',
      fieldLabel: 'Question',
    }),
    [previewCompany, previewRole]
  )

  const persistRecord = async (record: SavedAnswer) => {
    const store = await loadAnswerStore()
    if (record.id) {
      store.update(record)
    } else {
      store.add(record)
    }
    await refresh()
    setStatus('Answer saved.')
  }

  return (
    <ThemeProvider theme={theme}>
      <LogoTitleBar>Job App Filler Options</LogoTitleBar>
      <Container maxWidth="lg" sx={{ py: 2 }}>
        <Typography variant="body2" sx={{ mb: 2 }}>
          Local Answer Manager. Records stay in the existing answers1010 Q&A
          store. Templates and BYO AI settings never leave this browser.
        </Typography>
        <Tabs
          value={tab}
          onChange={(_, value) => {
            setTab(value)
            setStatus('')
          }}
          sx={{ mb: 2 }}
        >
          <Tab label="Answers" />
          <Tab label="Match Inspector" />
          <Tab label="Resume / Bio" />
          <Tab label="BYO AI" />
          <Tab label="Import / Export" />
        </Tabs>
        {status && (
          <Alert severity="success" sx={{ mb: 2 }} onClose={() => setStatus('')}>
            {status}
          </Alert>
        )}
        {tab === 0 && (
          <Stack spacing={2}>
            <Stack direction="row" spacing={1}>
              <TextField
                size="small"
                label="Preview company"
                value={previewCompany}
                onChange={(e) => setPreviewCompany(e.target.value)}
              />
              <TextField
                size="small"
                label="Preview role"
                value={previewRole}
                onChange={(e) => setPreviewRole(e.target.value)}
              />
            </Stack>
            <AnswerManager
              answers={answers}
              previewContext={previewContext}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onSave={persistRecord}
              onDelete={async (id) => {
                const store = await loadAnswerStore()
                store.delete(id)
                setSelectedId(null)
                await refresh()
                setStatus('Answer deleted.')
              }}
            />
          </Stack>
        )}
        {tab === 1 && (
          <MatchInspectorPanel
            answers={answers}
            onEdit={(id) => {
              setSelectedId(id)
              setTab(0)
            }}
            onCreate={({ fieldName, fieldType, section }) => {
              persistRecord({
                section,
                fieldType,
                fieldName,
                answer: '',
              } as SavedAnswer)
              setTab(0)
            }}
            onPick={async (match: RankedMatch, queryFieldName: string) => {
              const store = await loadAnswerStore()
              const record = store.get(match.id)
              if (!record) return
              const aliases = Array.from(
                new Set([...(record.aliases || []), queryFieldName].filter(Boolean))
              )
              store.update({ ...record, aliases })
              await refresh()
              setStatus(`Added alias "${queryFieldName}" to answer #${match.id}.`)
            }}
          />
        )}
        {tab === 2 && (
          <Stack spacing={2} maxWidth={720}>
            <Typography>
              Optional resume or bio text used as context for {'{{ai: ...}}'}{' '}
              templates. Stored only in chrome.storage.local.
            </Typography>
            <TextField
              multiline
              minRows={12}
              value={resumeBio}
              onChange={(e) => setResumeBio(e.target.value)}
            />
            <Button
              variant="contained"
              onClick={async () => {
                await saveResumeBio(resumeBio)
                setStatus('Resume / bio saved locally.')
              }}
            >
              Save resume / bio
            </Button>
          </Stack>
        )}
        {tab === 3 && <AiSettingsPanel />}
        {tab === 4 && (
          <Stack spacing={2} maxWidth={720}>
            <Button
              variant="outlined"
              onClick={async () => {
                const payload = buildAnswerExport(answers, resumeBio)
                const blob = new Blob([JSON.stringify(payload, null, 2)], {
                  type: 'application/json',
                })
                const url = URL.createObjectURL(blob)
                const link = document.createElement('a')
                link.href = url
                link.download = 'job-app-filler-answers.json'
                link.click()
                URL.revokeObjectURL(url)
              }}
            >
              Export answers JSON
            </Button>
            <Button variant="outlined" component="label">
              Import answers JSON
              <input
                hidden
                type="file"
                accept="application/json"
                onChange={async (event) => {
                  const file = event.target.files?.[0]
                  if (!file) return
                  const text = await file.text()
                  await importAnswersJson(text)
                  await refresh()
                  setStatus('Imported answers.')
                }}
              />
            </Button>
            <Box>
              <Typography variant="caption">
                API keys are never included in exports.
              </Typography>
            </Box>
          </Stack>
        )}
      </Container>
    </ThemeProvider>
  )
}
