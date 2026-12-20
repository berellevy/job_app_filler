import React, {
  createContext,
  Dispatch,
  FC,
  ReactNode,
  SetStateAction,
  useContext,
  useEffect,
  useState,
} from 'react'
import { BaseFormInput } from './services/formFields/baseFormInput'
import { EditableAnswerState } from './hooks/useEditableAnswerState'
import { PopperState, usePopperState } from './hooks/usePopperState'
import {
  dispatchFieldFilled,
  dispatchFieldSaved,
  dispatchFillStarted,
} from '@src/shared/applicationHistory/events'
import { stringifyAndRedactFieldValue } from './applicationHistory/fieldRegistry'
import { fieldKeyFromContainer } from '@src/shared/applicationHistory/fieldIdentity'

export type FillButtonState = {
  isDisabled: boolean
  onClick: () => Promise<void>
  isFilled: boolean
}

export type SaveButtonState = {
  showSuccessBadge: boolean
  clickHandler: () => void
}

export type LocalAnswer = [string, Boolean]

export interface AppContextType {
  backend: BaseFormInput<any>
  refresh: () => Promise<void>
  init: () => Promise<void>
  fillButton: FillButtonState
  saveButton: SaveButtonState
  deleteAnswer: (id: number) => Promise<void>
  currentValue: any
  setCurrentValue: (_: any) => void
  isFilled: boolean
  editableAnswer: LocalAnswer[]
  setEditableAnswer: Dispatch<SetStateAction<LocalAnswer[]>>
  editableAnswerState: EditableAnswerState
  moreInfoPopper: PopperState

  fieldNotice: string | null
}

const AppContext = createContext<AppContextType>(null)

export const useAppContext = () => useContext(AppContext)

export const ContextProvider: FC<{
  children: ReactNode
  backend: BaseFormInput<any>
}> = ({ children, backend }) => {
  const [currentValue, setCurrentValue] = useState<any>(null)
  const [fillButtonDisabled, setFillButtonDisabled] = useState<boolean>(false)
  const [editableAnswer, setEditableAnswer] = useState<LocalAnswer[]>([])
  const editableAnswerState: EditableAnswerState =
    backend.editableAnswerHook(backend)
  const fieldNotice = backend.fieldNotice
  useEffect(() => {
    ;(async () => {
      await editableAnswerState.init()
      await refresh()
      await handleFill()
    })()
    backend.element.addEventListener(backend.reactMessageEventId, refresh)
    return () => {
      backend.element.removeEventListener(backend.reactMessageEventId, refresh)
    }
  }, [])

  const init = async () => {
    await editableAnswerState.init()
    await refresh()
  }

  const refresh = async () => {
    setCurrentValue(backend.currentValue())
  }

  const isFilled =
    editableAnswerState.answers.length > 0 &&
    backend.isFilled(
      backend.currentValue(),
      backend.answerValue.prepForFill(editableAnswerState.answers)
    )

  const deleteAnswer: AppContextType['deleteAnswer'] = async (id: number) => {
    await backend.deleteAnswer(id)
    await refresh()
  }

  const handleFill = async () => {
    setFillButtonDisabled(true)
    dispatchFillStarted({
      triggerSource: 'fill',
      applicationUrl: window.location.href,
    })
    try {
      await backend.fill()
      await refresh()
      const filledValue = stringifyAndRedactFieldValue(backend, backend.currentValue())
      dispatchFieldFilled({
        fieldKey: fieldKeyFromContainer(
          backend.element,
          backend.section,
          backend.fieldName || backend.fieldType
        ),
        questionLabel: backend.fieldName || backend.fieldType,
        section: backend.section,
        fieldType: backend.fieldType,
        filledValue,
        status: backend.error ? 'error' : filledValue ? 'filled' : 'unmatched',
        answerSource: 'fill',
        timestamp: new Date().toISOString(),
      })
    } catch (error) {
      dispatchFieldFilled({
        fieldKey: fieldKeyFromContainer(
          backend.element,
          backend.section,
          backend.fieldName || backend.fieldType
        ),
        questionLabel: backend.fieldName || backend.fieldType,
        section: backend.section,
        fieldType: backend.fieldType,
        filledValue: stringifyAndRedactFieldValue(backend, backend.currentValue()),
        status: 'error',
        answerSource: 'fill',
        timestamp: new Date().toISOString(),
      })
      throw error
    } finally {
      setFillButtonDisabled(false)
    }
  }
  const {saveButtonClickHandler} = backend
  const moreInfoPopper = usePopperState({init, backend})
  const value: AppContextType = {
    backend,
    refresh,
    init,
    deleteAnswer,
    editableAnswer,
    setEditableAnswer,
    currentValue,
    setCurrentValue,
    isFilled,
    moreInfoPopper,
    editableAnswerState,
    fieldNotice,
    fillButton: {
      isDisabled: fillButtonDisabled,
      onClick: handleFill,
      isFilled: editableAnswerState.answers.length > 0 && isFilled,
    },
    saveButton: {
      showSuccessBadge: editableAnswerState.answers.length > 0,
      clickHandler: () => {
        const result = saveButtonClickHandler(backend.fieldSnapshot, {
          moreInfoPopper,
          init,
          editableAnswerState,
          backend,
        })
        const filledValue = stringifyAndRedactFieldValue(backend, backend.currentValue())
        dispatchFieldSaved({
          fieldKey: fieldKeyFromContainer(
            backend.element,
            backend.section,
            backend.fieldName || backend.fieldType
          ),
          questionLabel: backend.fieldName || backend.fieldType,
          section: backend.section,
          fieldType: backend.fieldType,
          filledValue,
          status: filledValue ? 'filled' : 'unmatched',
          answerSource: 'saved-answer',
          timestamp: new Date().toISOString(),
        })
        return result
      },
    },
  }
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
