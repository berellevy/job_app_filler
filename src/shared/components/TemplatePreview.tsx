import { Alert, Typography } from '@mui/material'
import React, { FC, useMemo } from 'react'
import { resolveTemplateString } from '../templates/resolve'
import { containsAiTemplate } from '../templates/tokens'
import { EMPTY_TEMPLATE_CONTEXT, TemplateContext } from '../templates/types'

const stringifyAnswer = (value: unknown): string => {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(stringifyAnswer).join(', ')
  if (value && typeof value === 'object') {
    const record = value as { relative?: boolean; value?: unknown }
    if (record.relative && typeof record.value === 'string') {
      return `{{${record.value}}}`
    }
    return JSON.stringify(value)
  }
  return String(value ?? '')
}

export const TemplatePreview: FC<{
  value: unknown
  context?: TemplateContext
}> = ({ value, context = EMPTY_TEMPLATE_CONTEXT }) => {
  const source = stringifyAnswer(value)
  const preview = useMemo(
    () => resolveTemplateString(source, context),
    [source, context]
  )
  if (!source.includes('{{') && !(value && typeof value === 'object' && (value as { relative?: boolean }).relative)) {
    return null
  }
  return (
    <>
      <Typography variant="caption" display="block">
        Live preview: {preview.output}
      </Typography>
      {containsAiTemplate(source) && (
        <Alert severity="info" sx={{ mt: 0.5, py: 0 }}>
          AI runs at fill time after inner tokens are resolved. Preview shows the
          stored prompt, not the model output.
        </Alert>
      )}
      {preview.errors.map((error) => (
        <Alert key={error.token} severity="warning" sx={{ mt: 0.5, py: 0 }}>
          {error.token}: {error.message}
        </Alert>
      ))}
    </>
  )
}
