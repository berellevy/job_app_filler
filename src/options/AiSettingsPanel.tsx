import {
  Alert,
  Button,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material'
import React, { FC, useEffect, useState } from 'react'
import { loadAiSettings, saveAiSettings } from '@src/shared/ai/storage'
import { AI_TEST_MESSAGE } from '@src/shared/ai/messages'
import {
  AiProviderId,
  AiSettings,
  DEFAULT_AI_SETTINGS,
  DEFAULT_BASE_URLS,
  DEFAULT_MODELS,
} from '@src/shared/ai/types'

const PROVIDERS: { id: AiProviderId; label: string }[] = [
  { id: 'openai', label: 'OpenAI' },
  { id: 'anthropic', label: 'Anthropic' },
  { id: 'gemini', label: 'Google Gemini' },
  { id: 'openrouter', label: 'OpenRouter' },
  { id: 'ollama', label: 'Ollama' },
  { id: 'custom', label: 'Custom OpenAI-compatible' },
]

export const AiSettingsPanel: FC = () => {
  const [settings, setSettings] = useState<AiSettings>(DEFAULT_AI_SETTINGS)
  const [status, setStatus] = useState<string>('')
  const [testing, setTesting] = useState(false)

  useEffect(() => {
    loadAiSettings().then(setSettings)
  }, [])

  const update = (patch: Partial<AiSettings>) => {
    setSettings((current) => ({ ...current, ...patch }))
  }

  return (
    <Stack spacing={2} maxWidth={640}>
      <Typography variant="body2">
        API keys stay in chrome.storage.local on this browser. AI only runs when
        an answer contains {'{{ai: ...}}'}. There is no AI field mapping.
      </Typography>
      <TextField
        select
        label="Provider"
        value={settings.provider}
        onChange={(e) => {
          const provider = e.target.value as AiProviderId
          update({
            provider,
            model: DEFAULT_MODELS[provider],
            baseUrl: provider === 'custom' ? settings.baseUrl : '',
          })
        }}
      >
        {PROVIDERS.map((provider) => (
          <MenuItem key={provider.id} value={provider.id}>
            {provider.label}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        label="API key"
        type="password"
        value={settings.apiKey}
        onChange={(e) => update({ apiKey: e.target.value })}
        helperText={
          settings.provider === 'ollama'
            ? 'Optional for local Ollama.'
            : 'Stored locally only.'
        }
      />
      <TextField
        label="Model"
        value={settings.model}
        onChange={(e) => update({ model: e.target.value })}
      />
      <TextField
        label="Custom base URL"
        value={settings.baseUrl}
        onChange={(e) => update({ baseUrl: e.target.value })}
        placeholder={DEFAULT_BASE_URLS[settings.provider]}
        helperText="Leave blank to use the provider default. Required for Custom."
      />
      <FormControlLabel
        control={
          <Switch
            checked={settings.attachResumeBio}
            onChange={(e) => update({ attachResumeBio: e.target.checked })}
          />
        }
        label="Attach local resume/bio context to AI prompts"
      />
      <Stack direction="row" spacing={1}>
        <Button
          variant="contained"
          onClick={async () => {
            await saveAiSettings(settings)
            setStatus('Saved locally.')
          }}
        >
          Save AI settings
        </Button>
        <Button
          variant="outlined"
          disabled={testing}
          onClick={async () => {
            setTesting(true)
            setStatus('Testing connection...')
            try {
              await saveAiSettings(settings)
              if (settings.provider === 'custom' && settings.baseUrl) {
                const origin = new URL(settings.baseUrl).origin + '/*'
                await chrome.permissions.request({ origins: [origin] })
              }
              const result = await chrome.runtime.sendMessage({
                type: AI_TEST_MESSAGE,
              })
              setStatus(
                result?.ok
                  ? `Connection succeeded: ${result.text}`
                  : result?.error || 'Connection failed'
              )
            } catch (error) {
              setStatus(error instanceof Error ? error.message : String(error))
            } finally {
              setTesting(false)
            }
          }}
        >
          Test Connection
        </Button>
      </Stack>
      {status && <Alert severity={status.startsWith('Connection succeeded') ? 'success' : 'info'}>{status}</Alert>}
    </Stack>
  )
}
