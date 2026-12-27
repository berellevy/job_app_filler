import {
  Box,
  Button,
  Chip,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material'
import React, { FC, useMemo, useState } from 'react'
import { SavedAnswer } from '@src/contentScript/utils/storage/DataStoreTypes'
import { TemplateChips } from '@src/shared/components/TemplateChips'
import { TemplatePreview } from '@src/shared/components/TemplatePreview'
import {
  answerToEditorText,
  editorTextToAnswer,
  emptyRecord,
  parseCsvList,
} from '@src/shared/answers/recordEditor'
import { MatchingRule, MatchingRuleType } from '@src/shared/answers/types'
import { reorderList } from '@src/shared/matching/variants'
import { TemplateContext } from '@src/shared/templates/types'
import { DeleteIcon } from '@src/shared/utils/icons'

const FIELD_TYPES = [
  'TextInput',
  'SimpleDropdown',
  'MonthDayYear',
  'MonthYear',
  'Year',
  'PasswordInput',
  'BooleanCheckbox',
  'BooleanRadio',
]

export const AnswerManager: FC<{
  answers: SavedAnswer[]
  previewContext: TemplateContext
  onSave: (record: SavedAnswer | Omit<SavedAnswer, 'id'>) => Promise<void>
  onDelete: (id: number) => Promise<void>
  selectedId?: number | null
  onSelect: (id: number | null) => void
}> = ({ answers, previewContext, onSave, onDelete, selectedId, onSelect }) => {
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState(emptyRecord())
  const [answerText, setAnswerText] = useState('')
  const [aliasText, setAliasText] = useState('')

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return answers
    return answers.filter((answer) =>
      [answer.fieldName, answer.section, answer.fieldType, String(answer.answer)]
        .join(' ')
        .toLowerCase()
        .includes(needle)
    )
  }, [answers, query])

  const loadRecord = (record: SavedAnswer) => {
    onSelect(record.id)
    setDraft({
      id: record.id,
      section: record.section,
      fieldType: record.fieldType,
      fieldName: record.fieldName,
      answer: record.answer,
      aliases: record.aliases || [],
      matchingRules: record.matchingRules || [],
      variants: record.variants || [],
    })
    setAnswerText(answerToEditorText(record.answer))
    setAliasText((record.aliases || []).join(', '))
  }

  const startNew = () => {
    onSelect(null)
    setDraft(emptyRecord())
    setAnswerText('')
    setAliasText('')
  }

  const backups = Array.isArray(draft.answer)
    ? (draft.answer as unknown[]).map(String)
    : answerText.split('\n')

  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
      <Box sx={{ minWidth: 280, flex: 1 }}>
        <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
          <TextField
            size="small"
            fullWidth
            label="Search answers"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Button variant="contained" onClick={startNew}>
            New
          </Button>
        </Stack>
        <Stack spacing={1} sx={{ maxHeight: 640, overflow: 'auto' }}>
          {filtered.map((answer) => (
            <Box
              key={answer.id}
              onClick={() => loadRecord(answer)}
              sx={{
                p: 1,
                border: '1px solid',
                borderColor: selectedId === answer.id ? 'primary.main' : 'divider',
                borderRadius: 1,
                cursor: 'pointer',
              }}
            >
              <Typography variant="subtitle2">{answer.fieldName}</Typography>
              <Typography variant="caption">
                {answer.section || '(no section)'} · {answer.fieldType}
              </Typography>
            </Box>
          ))}
        </Stack>
      </Box>
      <Box sx={{ flex: 2 }}>
        <Typography variant="h6" gutterBottom>
          {draft.id ? `Edit answer #${draft.id}` : 'Create answer'}
        </Typography>
        <Stack spacing={1.5}>
          <TextField
            label="Question"
            value={draft.fieldName}
            onChange={(e) => setDraft({ ...draft, fieldName: e.target.value })}
          />
          <TextField
            label="Section"
            value={draft.section}
            onChange={(e) => setDraft({ ...draft, section: e.target.value })}
          />
          <TextField
            select
            label="Field type"
            value={draft.fieldType}
            onChange={(e) => setDraft({ ...draft, fieldType: e.target.value })}
          >
            {FIELD_TYPES.map((type) => (
              <MenuItem key={type} value={type}>
                {type}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            label="Answer / backups (one per line for dropdowns)"
            multiline
            minRows={3}
            value={answerText}
            onChange={(e) => {
              setAnswerText(e.target.value)
              setDraft({
                ...draft,
                answer: editorTextToAnswer(e.target.value, draft.fieldType),
              })
            }}
          />
          {draft.fieldType === 'SimpleDropdown' && (
            <Stack spacing={0.5}>
              <Typography variant="caption">Backup order</Typography>
              {backups.filter(Boolean).map((backup, index) => (
                <Stack key={`${backup}-${index}`} direction="row" spacing={1}>
                  <Chip label={`${index + 1}. ${backup}`} />
                  <Button
                    size="small"
                    disabled={index === 0}
                    onClick={() => {
                      const next = reorderList(backups.filter(Boolean), index, index - 1)
                      setAnswerText(next.join('\n'))
                      setDraft({ ...draft, answer: next })
                    }}
                  >
                    Up
                  </Button>
                  <Button
                    size="small"
                    disabled={index === backups.filter(Boolean).length - 1}
                    onClick={() => {
                      const next = reorderList(backups.filter(Boolean), index, index + 1)
                      setAnswerText(next.join('\n'))
                      setDraft({ ...draft, answer: next })
                    }}
                  >
                    Down
                  </Button>
                </Stack>
              ))}
            </Stack>
          )}
          <TemplateChips
            onInsert={(value) => {
              const next = `${answerText}${answerText ? ' ' : ''}${value}`
              setAnswerText(next)
              setDraft({
                ...draft,
                answer: editorTextToAnswer(next, draft.fieldType),
              })
            }}
          />
          <TemplatePreview value={draft.answer} context={previewContext} />
          <TextField
            label="Aliases (comma separated)"
            value={aliasText}
            onChange={(e) => {
              setAliasText(e.target.value)
              setDraft({ ...draft, aliases: parseCsvList(e.target.value) })
            }}
          />
          <Typography variant="subtitle2">Matching rules</Typography>
          {draft.matchingRules.map((rule, index) => (
            <Stack key={index} direction="row" spacing={1}>
              <TextField
                select
                size="small"
                value={rule.type}
                onChange={(e) => {
                  const matchingRules = draft.matchingRules.slice()
                  matchingRules[index] = {
                    ...rule,
                    type: e.target.value as MatchingRuleType,
                  }
                  setDraft({ ...draft, matchingRules })
                }}
              >
                {(['exact', 'contains', 'startsWith', 'alias'] as MatchingRuleType[]).map(
                  (type) => (
                    <MenuItem key={type} value={type}>
                      {type}
                    </MenuItem>
                  )
                )}
              </TextField>
              <TextField
                size="small"
                fullWidth
                value={rule.pattern}
                onChange={(e) => {
                  const matchingRules = draft.matchingRules.slice()
                  matchingRules[index] = { ...rule, pattern: e.target.value }
                  setDraft({ ...draft, matchingRules })
                }}
              />
              <IconButton
                onClick={() =>
                  setDraft({
                    ...draft,
                    matchingRules: draft.matchingRules.filter((_, i) => i !== index),
                  })
                }
              >
                <DeleteIcon />
              </IconButton>
            </Stack>
          ))}
          <Button
            size="small"
            onClick={() =>
              setDraft({
                ...draft,
                matchingRules: [
                  ...draft.matchingRules,
                  { type: 'contains', pattern: '' } as MatchingRule,
                ],
              })
            }
          >
            Add matching rule
          </Button>
          <Typography variant="subtitle2">Company / role variants</Typography>
          {draft.variants.map((variant, index) => (
            <Stack key={index} spacing={1} sx={{ p: 1, border: '1px solid #ddd' }}>
              <TextField
                size="small"
                label="Company"
                value={variant.company || ''}
                onChange={(e) => {
                  const variants = draft.variants.slice()
                  variants[index] = { ...variant, company: e.target.value }
                  setDraft({ ...draft, variants })
                }}
              />
              <TextField
                size="small"
                label="Role"
                value={variant.role || ''}
                onChange={(e) => {
                  const variants = draft.variants.slice()
                  variants[index] = { ...variant, role: e.target.value }
                  setDraft({ ...draft, variants })
                }}
              />
              <TextField
                size="small"
                label="Variant answer"
                value={answerToEditorText(variant.answer)}
                onChange={(e) => {
                  const variants = draft.variants.slice()
                  variants[index] = {
                    ...variant,
                    answer: editorTextToAnswer(e.target.value, draft.fieldType),
                  }
                  setDraft({ ...draft, variants })
                }}
              />
              <Button
                size="small"
                onClick={() =>
                  setDraft({
                    ...draft,
                    variants: draft.variants.filter((_, i) => i !== index),
                  })
                }
              >
                Remove variant
              </Button>
            </Stack>
          ))}
          <Button
            size="small"
            onClick={() =>
              setDraft({
                ...draft,
                variants: [...draft.variants, { company: '', role: '', answer: '' }],
              })
            }
          >
            Add company/role variant
          </Button>
          <Stack direction="row" spacing={1}>
            <Button
              variant="contained"
              onClick={() =>
                onSave({
                  ...(draft.id ? { id: draft.id } : {}),
                  section: draft.section,
                  fieldType: draft.fieldType,
                  fieldName: draft.fieldName,
                  answer: editorTextToAnswer(answerText, draft.fieldType),
                  aliases: parseCsvList(aliasText),
                  matchingRules: draft.matchingRules.filter((rule) => rule.pattern),
                  variants: draft.variants,
                } as SavedAnswer)
              }
            >
              Save
            </Button>
            {draft.id && (
              <Button color="error" onClick={() => onDelete(draft.id!)}>
                Delete
              </Button>
            )}
          </Stack>
        </Stack>
      </Box>
    </Stack>
  )
}
