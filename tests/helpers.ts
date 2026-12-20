import { readFileSync } from 'fs'
import path from 'path'

export function loadFixture(name: string): string {
  return readFileSync(path.resolve(__dirname, 'fixtures', name), 'utf8')
}

export function mountFixture(name: string): void {
  document.body.innerHTML = loadFixture(name)
}
