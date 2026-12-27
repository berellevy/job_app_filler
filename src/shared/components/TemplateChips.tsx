import { Chip, Stack, Typography } from '@mui/material'
import React, { FC } from 'react'
import { TEMPLATE_CHIPS } from '../templates'

export const TemplateChips: FC<{
  onInsert: (value: string) => void
}> = ({ onInsert }) => {
  return (
    <Stack spacing={0.5}>
      <Typography variant="caption">Template chips</Typography>
      <Stack direction="row" flexWrap="wrap" gap={0.5}>
        {TEMPLATE_CHIPS.map((chip) => (
          <Chip
            key={chip.label}
            size="small"
            label={chip.label}
            onClick={() => onInsert(chip.insert)}
            variant="outlined"
          />
        ))}
      </Stack>
    </Stack>
  )
}
