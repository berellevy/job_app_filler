import { getElement } from "@src/shared/utils/getElements";
import { fillReactTextInput } from "../utils";
import { GreenhouseReactBaseInput } from "./GreenhouseReactBaseInput";
import { xpaths } from "./xpaths";
import { sleep } from "@src/shared/utils/async";
import fieldFillerQueue from "@src/shared/utils/fieldFillerQueue";



export class Textarea extends GreenhouseReactBaseInput<any> {
  static XPATH = xpaths.TEXTAREA
  fieldType = 'TextInput'
  
  get labelElement(): HTMLElement {
    return getElement(this.element, `.//label`)
  }

  get inputElement(): HTMLInputElement {
    return getElement(this.element, './/textarea') as HTMLInputElement
  }

  listenForChanges(): void {
    this.inputElement.addEventListener("input", () => {
      this.triggerReactUpdate()
    })
  }

  currentValue() {
    return this.inputElement.value
  }
  async fill(): Promise<void> {
    await fieldFillerQueue.enqueue(async () => {
      const answers = await this.answer()
      if (answers.length === 0) {
        return
      }
      const value = String(answers[0].answer ?? '')
      for (let attempt = 0; attempt < 8; attempt += 1) {
        fillReactTextInput(this.inputElement, value)
        await sleep(80)
        if (this.inputElement.value === value) {
          await sleep(120)
          if (this.inputElement.value === value) {
            return
          }
        }
      }
    })
  }
}