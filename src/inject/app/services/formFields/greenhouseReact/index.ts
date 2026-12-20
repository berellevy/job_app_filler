import { getElement } from '@src/shared/utils/getElements'
import { AddressSearchable } from './AddressSearchable'
import { CheckboxBoolean } from './CheckboxBoolean'
import { CheckboxMulti } from './CheckboxMulti'
import { DropdownMultiSearchable } from './DropdownMultiSearchable'
import { DropdownSearchable } from './DropdownSearchable'
import { File } from './File'
import { NumberInput } from './NumberInput'
import { Section } from './Section'
import { Textarea } from './Textarea'
import { TextInput } from './TextInput'

const APPLICATION_CONTAINER_XPATH = `.//div[@class="application--container"]`

const inputs = [
  TextInput,
  Textarea,
  File,
  DropdownMultiSearchable,
  DropdownSearchable,
  CheckboxMulti,
  CheckboxBoolean,
  NumberInput,
  AddressSearchable,
]

function getApplicationContainerElement(): HTMLElement | null {
  return getElement(document, APPLICATION_CONTAINER_XPATH)
}

export const RegisterInputs = async (node: Node = document) => {
  if (getApplicationContainerElement()) {
    await Section.autoDiscover(node)
    await Promise.all(inputs.map((input) => input.autoDiscover(node)))
  }
}
