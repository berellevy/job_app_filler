import { getElement } from '@src/shared/utils/getElements';
import { AddressSearchable } from './AddressSearchable';
import { CheckboxBoolean } from './CheckboxBoolean';
import { CheckboxMulti } from './CheckboxMulti';
import { DropdownMultiSearchable } from './DropdownMultiSearchable';
import { DropdownSearchable } from './DropdownSearchable';
import { File } from './File';
import { NumberInput } from './NumberInput';
import { Section } from './Section';
import { Textarea } from './Textarea';
import { TextInput } from './TextInput';

const APPLICATION_CONTAINER_XPATH = [
  `.//div[contains(@class,"application--container")]`,
  ` | .//div[contains(@class,"application--form")]`,
  ` | .//*[@id="application"]`,
  ` | .//*[@id="application-form"]`,
  ` | .//div[contains(@class,"application--questions")]`,
  ` | .//div[contains(@class,"text-input-wrapper")]`,
].join('');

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
];

export const findApplicationContainer = (
  root: Node = document,
): HTMLElement | null => {
  return getElement(root, APPLICATION_CONTAINER_XPATH);
};

export const RegisterInputs = async (node: Node = document) => {
  if (!findApplicationContainer(document)) {
    return;
  }
  await Section.autoDiscover(node);
  await Promise.all(inputs.map((input) => input.autoDiscover(node)));
};
