import { Button, Stack, TextField, Typography } from '@mui/material'
import React, { FC, useState } from 'react'
import { useAppContext } from '../AppContext'
import { parseCsvList } from '@src/shared/answers/recordEditor'
import { MatchingRule } from '@src/shared/answers/types'

export const AnswerExtrasEditor: FC<{ id: number }> = ({ id }) => {
  const {
    editableAnswerState: { answers, saveAnswer },
  } = useAppContext()
  const current = answers.find((answer) => answer.id === id)
  const [aliases, setAliases] = useState(
    (current?.originalAnswer.aliases || []).join(', ')
  )
  const [ruleText, setRuleText] = useState(
    (current?.originalAnswer.matchingRules || [])
      .map((rule) => `${rule.type}:${rule.pattern}`)
      .join('\n')
  )
  const [variantText, setVariantText] = useState(
    JSON.stringify(current?.originalAnswer.variants || [], null, 2)
  )

  if (!current || current.isNew) return null

  return (
    <Stack spacing={1} sx={{ mt: 1 }}>
      <Typography variant="caption">Aliases, matching rules, variants</Typography>
      <TextField
        size="small"
        label="Aliases"
        value={aliases}
        onChange={(e) => setAliases(e.target.value)}
      />
      <TextField
        size="small"
        label="Matching rules (type:pattern per line)"
        multiline
        minRows={2}
        value={ruleText}
        onChange={(e) => setRuleText(e.target.value)}
      />
      <TextField
        size="small"
        label="Company/role variants JSON"
        multiline
        minRows={2}
        value={variantText}
        onChange={(e) => setVariantText(e.target.value)}
      />
      <Button
        size="small"
        onClick={async () => {
          const matchingRules: MatchingRule[] = ruleText
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line) => {
              const [type, ...rest] = line.split(':')
              return {
                type: (type || 'contains') as MatchingRule['type'],
                pattern: rest.join(':').trim(),
              }
            })
          let variants = current.originalAnswer.variants || []
          try {
            variants = JSON.parse(variantText)
          } catch {
            variants = current.originalAnswer.variants || []
          }
          current.originalAnswer.aliases = parseCsvList(aliases)
          current.originalAnswer.matchingRules = matchingRules
          current.originalAnswer.variants = variants
          await saveAnswer(id)
        }}
      >
        Save matching extras
      </Button>
    </Stack>
  )
}
