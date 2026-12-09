import { describe, expect, it } from 'vitest'
import { validateContent } from '../src/game/content/validate.ts'
import type { RawContent } from '../src/game/content/validate.ts'
import { loadRawContent } from '../tools/loadContent.ts'

/** A fresh deep copy of the real data, safe to break in a test. */
function freshContent(): RawContent {
  return structuredClone(loadRawContent())
}

/**
 * The loose JSON shape the tests poke at. Fields are plain strings and numbers
 * (not id unions) on purpose, so a test can write invalid values.
 */
interface LooseRaw {
  params: { support: Partial<Record<string, number>> }
  states: { id: string; region: string; electoralVotes: number; tile: { col: number; row: number }; shares: Record<string, number> }[]
  demographics: { topIssues: string[] }[]
}

/** Runs the validator on content changed by `mutate` and returns its errors. */
function errorsAfter(mutate: (raw: LooseRaw) => void): string[] {
  const raw = freshContent()
  mutate(raw as unknown as LooseRaw)
  const result = validateContent(raw)
  return result.ok ? [] : result.errors
}

describe('content data (Step 1)', () => {
  it('validates cleanly', () => {
    const result = validateContent(freshContent())
    expect(result.ok ? [] : result.errors).toEqual([])
  })

  it('has the world described in plan Sections 3 to 5', () => {
    const result = validateContent(freshContent())
    if (!result.ok) throw new Error('content invalid')
    const { states, regions, blocs, issues } = result.content
    expect(states).toHaveLength(18)
    expect(regions).toHaveLength(8)
    expect(blocs).toHaveLength(12)
    expect(issues).toHaveLength(9)
    expect(states.reduce((sum, s) => sum + s.electoralVotes, 0)).toBe(147)
  })
})

describe('validator catches broken content', () => {
  it('rejects shares that do not sum to 100', () => {
    const errors = errorsAfter((raw) => { raw.states[0].shares.vet += 1 })
    expect(errors).toContain('states.meridia.shares: sum to 101, expected 100')
  })

  it('rejects an electoral vote total other than 147', () => {
    const errors = errorsAfter((raw) => { raw.states[0].electoralVotes = 17 })
    expect(errors).toContain('states: electoral votes total 148, expected 147')
  })

  it('rejects ids that do not resolve', () => {
    const errors = errorsAfter((raw) => { raw.states[1].region = 'XX' })
    expect(errors).toContain('states[1].region: unknown id "XX"')
  })

  it('rejects a bloc top issue that does not exist', () => {
    const errors = errorsAfter((raw) => { raw.demographics[0].topIssues[2] = 'weather' })
    expect(errors).toContain('demographics[0].topIssues[2]: unknown id "weather"')
  })

  it('rejects a missing or duplicated state', () => {
    const errors = errorsAfter((raw) => { raw.states[1] = raw.states[0] })
    expect(errors).toContain('states: duplicate id "meridia"')
    expect(errors).toContain('states: missing id "saltmarsh"')
  })

  it('rejects a missing param', () => {
    const errors = errorsAfter((raw) => { delete raw.params.support.policyWeight })
    expect(errors).toContain('params.support: missing key "policyWeight"')
  })

  it('rejects overlapping map tiles', () => {
    const errors = errorsAfter((raw) => { raw.states[1].tile = { col: 5, row: 1 } })
    expect(errors).toContain('states.saltmarsh.tile: (5,1) is already used by meridia')
  })
})
