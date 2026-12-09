/**
 * Reads the raw JSON data files from `src/data` (Node only). Values come back
 * as `unknown`; pass them to `validateContent` to get typed content.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { RawContent } from '../src/game/content/validate.ts'

const DATA_DIR = fileURLToPath(new URL('../src/data/', import.meta.url))

function readJson(fileName: string): unknown {
  return JSON.parse(readFileSync(`${DATA_DIR}${fileName}`, 'utf8'))
}

export function loadRawContent(): RawContent {
  return {
    params: readJson('params.json'),
    issues: readJson('issues.json'),
    regions: readJson('regions.json'),
    states: readJson('states.json'),
    demographics: readJson('demographics.json'),
  }
}
