import React, { FC, useState } from 'react'
import { Box, Tab, Tabs, Typography } from '@mui/material'
import Markdown from 'mui-markdown'

export const MarkdownBlock: FC<{ markdown: string }> = ({ markdown }) => {
  const [tab, setTab] = useState<'rendered' | 'source'>('rendered')
  return (
    <Box>
      <Tabs
        value={tab}
        onChange={(_event, value: 'rendered' | 'source') => setTab(value)}
        sx={{ mb: 1 }}
      >
        <Tab value="rendered" label="Rendered" />
        <Tab value="source" label="Source" />
      </Tabs>
      {tab === 'rendered' ? (
        <Box
          sx={{
            maxHeight: 360,
            overflow: 'auto',
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 1,
            p: 1.5,
          }}
        >
          {markdown ? (
            <Markdown options={{ disableParsingRawHTML: true }}>{markdown}</Markdown>
          ) : (
            <Typography variant="body2">No Markdown snapshot stored.</Typography>
          )}
        </Box>
      ) : (
        <Box
          component="pre"
          sx={{
            maxHeight: 360,
            overflow: 'auto',
            whiteSpace: 'pre-wrap',
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 1,
            p: 1.5,
            m: 0,
            fontSize: 12,
          }}
        >
          {markdown}
        </Box>
      )}
    </Box>
  )
}
