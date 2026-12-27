export const AI_COMPLETE_MESSAGE = 'JAF_AI_COMPLETE'
export const AI_TEST_MESSAGE = 'JAF_AI_TEST'

export type AiRuntimeMessage =
  | {
      type: typeof AI_COMPLETE_MESSAGE
      prompt: string
      questionContext?: {
        questionLabel?: string
        company?: string
        role?: string
        fieldType?: string
      }
      templateContext?: {
        company: string
        role: string
        jobTitle: string
        url: string
        domain: string
        pageTitle: string
        fieldLabel: string
      }
    }
  | {
      type: typeof AI_TEST_MESSAGE
    }
