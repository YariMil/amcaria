/**
 * Content validator for the Step 1 data files (plan Section 2, rule 6).
 *
 * `validateContent` takes the raw parsed JSON of each file as `unknown` and
 * either returns fully typed `Content` or a list of every problem found. It runs
 * in two passes:
 *   1. Shape: each file is read field by field (types, ranges, known ids).
 *   2. World rules: cross-file facts, e.g. shares sum to 100 per state,
 *      electoral votes total 147, every region has a state, tiles don't overlap.
 * Framework-free, so the CLI (`tools/validate.ts`), the tests and later the
 * app itself can all call it.
 */
import { BLOC_IDS, ISSUE_IDS, MAP_GRID, REGION_IDS, STATE_IDS } from '../core/ids.ts'
import type { IssueId } from '../core/ids.ts'
import { PARAMS_SPEC } from './paramsSpec.ts'
import type { Params } from './paramsSpec.ts'
import {
  asArray, asObject, checkExactKeys, checkId, checkIdCoverage, checkNumber,
  readId, readIdRecord, readNumber, readString, readStringArray,
} from './readers.ts'
import type { Errors } from './readers.ts'
import type {
  BlocRecord, Content, IssueRecord, RegionAdjacency, RegionRecord, StateRecord,
} from './types.ts'

/** The raw, unchecked contents of each data file. */
export interface RawContent {
  params: unknown
  issues: unknown
  regions: unknown
  states: unknown
  demographics: unknown
}

export type ValidationResult =
  | { ok: true; content: Content }
  | { ok: false; errors: string[] }

export function validateContent(raw: RawContent): ValidationResult {
  const errors: Errors = []
  const params = parseParams(raw.params, errors)
  const issues = parseIssues(raw.issues, errors)
  const { regions, adjacency } = parseRegionsFile(raw.regions, errors)
  const states = parseStates(raw.states, errors)
  const blocs = parseBlocs(raw.demographics, errors)
  if (errors.length > 0) return { ok: false, errors }

  const content: Content = { params, issues, regions, adjacency, states, blocs }
  checkWorldRules(content, errors)
  return errors.length > 0 ? { ok: false, errors } : { ok: true, content }
}

// ---------------------------------------------------------------------------
// Pass 1: shape of each file
// ---------------------------------------------------------------------------

/** Walks PARAMS_SPEC so every group and key must exist and be in range. */
function parseParams(raw: unknown, errors: Errors): Params {
  const root = asObject(raw, 'params', errors)
  checkExactKeys(root, Object.keys(PARAMS_SPEC), 'params', errors)
  const result: Record<string, Record<string, number>> = {}
  for (const [group, rules] of Object.entries(PARAMS_SPEC)) {
    const path = `params.${group}`
    const source = asObject(root[group], path, errors)
    checkExactKeys(source, Object.keys(rules), path, errors)
    result[group] = {}
    for (const [key, rule] of Object.entries(rules)) {
      result[group][key] = readNumber(source, key, path, errors, rule)
    }
  }
  // Safe once the walk above passed: the object has exactly PARAMS_SPEC's shape.
  return result as Params
}

function parseIssues(raw: unknown, errors: Errors): IssueRecord[] {
  const issues = asArray(raw, 'issues', errors).map((item, i): IssueRecord => {
    const path = `issues[${i}]`
    const obj = asObject(item, path, errors)
    return {
      id: readId(obj, 'id', ISSUE_IDS, path, errors),
      name: readString(obj, 'name', path, errors),
      negativePole: readString(obj, 'negativePole', path, errors),
      positivePole: readString(obj, 'positivePole', path, errors),
    }
  })
  checkIdCoverage(issues, ISSUE_IDS, 'issues', errors)
  return issues
}

function parseRegionsFile(raw: unknown, errors: Errors): { regions: RegionRecord[]; adjacency: RegionAdjacency[] } {
  const root = asObject(raw, 'regions', errors)
  checkExactKeys(root, ['regions', 'adjacency'], 'regions', errors)
  const regions = asArray(root.regions, 'regions.regions', errors).map((item, i): RegionRecord => {
    const path = `regions.regions[${i}]`
    const obj = asObject(item, path, errors)
    return {
      id: readId(obj, 'id', REGION_IDS, path, errors),
      name: readString(obj, 'name', path, errors),
      economicStory: readString(obj, 'economicStory', path, errors),
      swingConflict: readString(obj, 'swingConflict', path, errors),
    }
  })
  checkIdCoverage(regions, REGION_IDS, 'regions.regions', errors)
  const adjacency = asArray(root.adjacency, 'regions.adjacency', errors).map((item, i): RegionAdjacency => {
    const path = `regions.adjacency[${i}]`
    const pair = asArray(item, path, errors)
    if (pair.length !== 2) errors.push(`${path}: expected a pair of region ids`)
    return [checkId(pair[0], REGION_IDS, `${path}[0]`, errors), checkId(pair[1], REGION_IDS, `${path}[1]`, errors)]
  })
  return { regions, adjacency }
}

function parseStates(raw: unknown, errors: Errors): StateRecord[] {
  const states = asArray(raw, 'states', errors).map((item, i) => parseState(item, `states[${i}]`, errors))
  checkIdCoverage(states, STATE_IDS, 'states', errors)
  return states
}

function parseState(item: unknown, path: string, errors: Errors): StateRecord {
  const obj = asObject(item, path, errors)
  const tile = asObject(obj.tile, `${path}.tile`, errors)
  return {
    id: readId(obj, 'id', STATE_IDS, path, errors),
    name: readString(obj, 'name', path, errors),
    region: readId(obj, 'region', REGION_IDS, path, errors),
    electoralVotes: readNumber(obj, 'electoralVotes', path, errors, { min: 1, integer: true }),
    mediaCost: readNumber(obj, 'mediaCost', path, errors, { min: 0.1, max: 5 }),
    tile: {
      col: readNumber(tile, 'col', `${path}.tile`, errors, { min: 0, max: MAP_GRID.columns - 1, integer: true }),
      row: readNumber(tile, 'row', `${path}.tile`, errors, { min: 0, max: MAP_GRID.rows - 1, integer: true }),
    },
    hooks: readStringArray(obj, 'hooks', path, errors),
    shares: readIdRecord(obj, 'shares', BLOC_IDS, path, errors, { min: 0, max: 100 }),
  }
}

function parseBlocs(raw: unknown, errors: Errors): BlocRecord[] {
  const blocs = asArray(raw, 'demographics', errors).map((item, i) => parseBloc(item, `demographics[${i}]`, errors))
  checkIdCoverage(blocs, BLOC_IDS, 'demographics', errors)
  return blocs
}

function parseBloc(item: unknown, path: string, errors: Errors): BlocRecord {
  const obj = asObject(item, path, errors)
  return {
    id: readId(obj, 'id', BLOC_IDS, path, errors),
    name: readString(obj, 'name', path, errors),
    description: readString(obj, 'description', path, errors),
    baseTurnout: readNumber(obj, 'baseTurnout', path, errors, { min: 0, max: 1 }),
    volatility: readNumber(obj, 'volatility', path, errors, { min: 0, max: 3 }),
    perk: readString(obj, 'perk', path, errors),
    ideals: readIdRecord(obj, 'ideals', ISSUE_IDS, path, errors, { min: -100, max: 100 }),
    topIssues: parseTopIssues(obj.topIssues, `${path}.topIssues`, errors),
  }
}

function parseTopIssues(raw: unknown, path: string, errors: Errors): BlocRecord['topIssues'] {
  const list = asArray(raw, path, errors)
  if (list.length !== 3) errors.push(`${path}: expected exactly 3 issues, got ${list.length}`)
  const ids = [0, 1, 2].map((i): IssueId => checkId(list[i], ISSUE_IDS, `${path}[${i}]`, errors))
  if (new Set(ids).size !== ids.length) errors.push(`${path}: issues must be distinct`)
  return [ids[0], ids[1], ids[2]]
}

// ---------------------------------------------------------------------------
// Pass 2: world rules that span files
// ---------------------------------------------------------------------------

function checkWorldRules(content: Content, errors: Errors): void {
  checkShareTotals(content.states, errors)
  checkElectoralVotes(content, errors)
  checkRegionsHaveStates(content, errors)
  checkAdjacency(content.adjacency, errors)
  checkTilesUnique(content.states, errors)
  checkParamConsistency(content.params, errors)
}

function checkShareTotals(states: StateRecord[], errors: Errors): void {
  for (const state of states) {
    const total = BLOC_IDS.reduce((sum, bloc) => sum + state.shares[bloc], 0)
    if (Math.abs(total - 100) > 1e-9) errors.push(`states.${state.id}.shares: sum to ${total}, expected 100`)
  }
}

function checkElectoralVotes({ states, params }: Content, errors: Errors): void {
  const total = states.reduce((sum, state) => sum + state.electoralVotes, 0)
  const expected = params.electoral.totalElectoralVotes
  if (total !== expected) errors.push(`states: electoral votes total ${total}, expected ${expected}`)
  const majority = Math.floor(expected / 2) + 1
  if (params.electoral.votesToWin !== majority) {
    errors.push(`params.electoral.votesToWin: ${params.electoral.votesToWin} is not a majority of ${expected} (expected ${majority})`)
  }
}

function checkRegionsHaveStates({ regions, states }: Content, errors: Errors): void {
  for (const region of regions) {
    if (!states.some((state) => state.region === region.id)) errors.push(`regions.${region.id}: has no states`)
  }
}

function checkAdjacency(adjacency: RegionAdjacency[], errors: Errors): void {
  const seen = new Set<string>()
  for (const [a, b] of adjacency) {
    if (a === b) errors.push(`regions.adjacency: ${a} cannot border itself`)
    const key = [a, b].sort().join('-')
    if (seen.has(key)) errors.push(`regions.adjacency: ${a}-${b} is listed twice`)
    seen.add(key)
  }
}

function checkTilesUnique(states: StateRecord[], errors: Errors): void {
  const owners = new Map<string, string>()
  for (const state of states) {
    const key = `${state.tile.col},${state.tile.row}`
    const other = owners.get(key)
    if (other) errors.push(`states.${state.id}.tile: (${key}) is already used by ${other}`)
    owners.set(key, state.id)
  }
}

/** Relationships between params that a per-key range check can't express. */
function checkParamConsistency(params: Params, errors: Errors): void {
  const { first, second, third } = params.issueWeights
  if (!(first >= second && second >= third)) errors.push('params.issueWeights: must be ordered first >= second >= third')
  const remainder = (1 - first - second - third) / (ISSUE_IDS.length - 3)
  checkNumber(remainder, 'params.issueWeights (weight of each non-top issue)', errors, { min: 0, max: third })

  const orderedPairs: [string, number, number][] = [
    ['params.turnout.min/max', params.turnout.min, params.turnout.max],
    ['params.momentum.min/max', params.momentum.min, params.momentum.max],
    ['params.undecided.breakMin/breakMax', params.undecided.breakMin, params.undecided.breakMax],
    ['params.swingProfile.salienceMin/salienceMax', params.swingProfile.salienceMin, params.swingProfile.salienceMax],
    ['params.swingProfile.closeMargin/leanMargin', params.swingProfile.closeMargin, params.swingProfile.leanMargin],
    ['params.swingProfile.minCloseStates/maxCloseStates', params.swingProfile.minCloseStates, params.swingProfile.maxCloseStates],
  ]
  for (const [label, low, high] of orderedPairs) {
    if (low > high) errors.push(`${label}: lower bound ${low} is above upper bound ${high}`)
  }
}
