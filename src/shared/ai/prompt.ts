import { resolveTemplateString } from '../templates/resolve'
import { TemplateContext } from '../templates/types'
import { AiQuestionContext } from './types'

export type PreparedAiPrompt = {
  prompt: string
  resolvedInnerTokens: boolean
}

export const prepareAiPrompt = (
  rawPrompt: string,
  templateContext: TemplateContext,
  questionContext: AiQuestionContext = {},
  resumeBio = '',
  attachResumeBio = true
): PreparedAiPrompt => {
  const resolved = resolveTemplateString(rawPrompt, templateContext)
  const sections = [resolved.output.trim()]
  const contextLines: string[] = []
  if (questionContext.questionLabel) {
    contextLines.push(`Question: ${questionContext.questionLabel}`)
  }
  if (questionContext.company || templateContext.company) {
    contextLines.push(
      `Company: ${questionContext.company || templateContext.company}`
    )
  }
  if (questionContext.role || templateContext.role) {
    contextLines.push(`Role: ${questionContext.role || templateContext.role}`)
  }
  if (questionContext.fieldType) {
    contextLines.push(`Field type: ${questionContext.fieldType}`)
  }
  if (contextLines.length) {
    sections.push(`Context:\n${contextLines.join('\n')}`)
  }
  if (attachResumeBio && resumeBio.trim()) {
    sections.push(`Resume / bio:\n${resumeBio.trim()}`)
  }
  sections.push(
    'Reply with only the answer text that should be filled into the form field.'
  )
  return {
    prompt: sections.filter(Boolean).join('\n\n'),
    resolvedInnerTokens: resolved.output !== rawPrompt,
  }
}
