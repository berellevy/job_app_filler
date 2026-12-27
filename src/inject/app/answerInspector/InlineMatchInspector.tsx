import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import React, { FC, useEffect, useState } from 'react'
import { useAppContext } from '../AppContext'
import { MatchInspectorTable } from '@src/shared/components/MatchInspectorTable'
import { MatchInspection, RankedMatch } from '@src/shared/answers/types'
import { contentScriptAPI } from '../services/contentScriptApi'
import { extractPageContext } from '@src/shared/templates/context'

export const InlineMatchInspector: FC = () => {
  const { backend, init, editableAnswerState } = useAppContext()
  const [inspection, setInspection] = useState<MatchInspection | null>(null)
  const [error, setError] = useState('')

  const refresh = async () => {
    try {
      const data = (await backend.inspectMatches()) as MatchInspection
      setInspection(data)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const answerSignature = editableAnswerState.answers
    .map((answer) => `${answer.id}:${String(answer.originalAnswer.answer)}`)
    .join('|')

  useEffect(() => {
    refresh()
  }, [backend.uuid, answerSignature])

  const pick = async (match: RankedMatch) => {
    const context = extractPageContext(document, backend.path.fieldName)
    await contentScriptAPI.send('updateAnswer', {
      id: match.id,
      answer: match.answer,
      matchType: match.matchType,
      aliases: Array.from(
        new Set([...(match.aliases || []), backend.path.fieldName])
      ),
      matchingRules: match.matchingRules,
      variants: match.variants,
      path: {
        section: match.section,
        fieldType: match.fieldType,
        fieldName: match.fieldName,
      },
    })
    await init()
    await refresh()
    void context
  }

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="h6">Match / Search Inspector</Typography>
        <Button size="small" onClick={refresh}>
          Refresh
        </Button>
      </Stack>
      <Typography variant="caption" display="block" sx={{ mb: 1 }}>
        Internal elasticlunr hits, alias/rule scores, and ranking reasons for
        this question.
      </Typography>
      {error && <Alert severity="warning">{error}</Alert>}
      <MatchInspectorTable
        inspection={inspection}
        onPick={pick}
        onEdit={(match) => {
          const existing = editableAnswerState.answers.find(
            (answer) => answer.id === match.id
          )
          if (existing) {
            editableAnswerState.setEditable(match.id, true)
          } else {
            editableAnswerState.addNewAnswer(backend.path, match.answer)
          }
        }}
        onCreate={() => {
          const { path, answer } = backend.fieldSnapshot
          editableAnswerState.addNewAnswer(path, answer)
        }}
      />
    </Box>
  )
}
