/**
 * Tiny helpers for reading untrusted JSON (`unknown`) into typed values.
 *
 * Each reader checks one thing and, instead of throwing, pushes a message like
 * `states[3].electoralVotes: expected an integer` onto a shared error list and
 * returns a harmless placeholder. That way one validation pass reports every
 * problem in the content at once, rather than stopping at the first.
 */

export type Errors = string[]
type Obj = Record<string, unknown>

export interface NumberRange {
  min?: number
  max?: number
  integer?: boolean
}

export function asObject(value: unknown, path: string, errors: Errors): Obj {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) return value as Obj
  errors.push(`${path}: expected an object`)
  return {}
}

export function asArray(value: unknown, path: string, errors: Errors): unknown[] {
  if (Array.isArray(value)) return value
  errors.push(`${path}: expected an array`)
  return []
}

export function readString(obj: Obj, key: string, path: string, errors: Errors): string {
  const value = obj[key]
  if (typeof value === 'string' && value.trim() !== '') return value
  errors.push(`${path}.${key}: expected a non-empty string`)
  return ''
}

/** Checks that a value is a finite number within an optional range. */
export function checkNumber(value: unknown, path: string, errors: Errors, range: NumberRange = {}): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    errors.push(`${path}: expected a number`)
    return 0
  }
  if (range.integer && !Number.isInteger(value)) errors.push(`${path}: expected an integer, got ${value}`)
  if (range.min !== undefined && value < range.min) errors.push(`${path}: ${value} is below the minimum ${range.min}`)
  if (range.max !== undefined && value > range.max) errors.push(`${path}: ${value} is above the maximum ${range.max}`)
  return value
}

export function readNumber(obj: Obj, key: string, path: string, errors: Errors, range?: NumberRange): number {
  return checkNumber(obj[key], `${path}.${key}`, errors, range)
}

/** Reads a string that must be one of a known id set (this is where ids "resolve"). */
export function checkId<Id extends string>(value: unknown, ids: readonly Id[], path: string, errors: Errors): Id {
  const match = ids.find((id) => id === value)
  if (match !== undefined) return match
  errors.push(`${path}: unknown id ${JSON.stringify(value)}`)
  return ids[0]
}

export function readId<Id extends string>(obj: Obj, key: string, ids: readonly Id[], path: string, errors: Errors): Id {
  return checkId(obj[key], ids, `${path}.${key}`, errors)
}

export function readStringArray(obj: Obj, key: string, path: string, errors: Errors): string[] {
  return asArray(obj[key], `${path}.${key}`, errors).map((item, i) => {
    if (typeof item === 'string' && item.trim() !== '') return item
    errors.push(`${path}.${key}[${i}]: expected a non-empty string`)
    return ''
  })
}

/** Reports keys that are missing from, or not allowed in, an object. */
export function checkExactKeys(obj: Obj, expected: readonly string[], path: string, errors: Errors): void {
  for (const key of expected) {
    if (!(key in obj)) errors.push(`${path}: missing key "${key}"`)
  }
  for (const key of Object.keys(obj)) {
    if (!expected.includes(key)) errors.push(`${path}: unexpected key "${key}"`)
  }
}

/**
 * Reads an object keyed by every id in `ids` (e.g. a bloc's ideal position per
 * issue) whose values are numbers in `range`.
 */
export function readIdRecord<Id extends string>(
  obj: Obj, key: string, ids: readonly Id[], path: string, errors: Errors, range: NumberRange,
): Record<Id, number> {
  const fullPath = `${path}.${key}`
  const source = asObject(obj[key], fullPath, errors)
  checkExactKeys(source, ids, fullPath, errors)
  const result = {} as Record<Id, number>
  for (const id of ids) result[id] = checkNumber(source[id], `${fullPath}.${id}`, errors, range)
  return result
}

/**
 * Checks that a list of records uses each id in `ids` exactly once, so every
 * expected issue/bloc/region/state is present and none is duplicated.
 */
export function checkIdCoverage(records: readonly { id: string }[], ids: readonly string[], label: string, errors: Errors): void {
  const seen = new Set<string>()
  for (const { id } of records) {
    if (seen.has(id)) errors.push(`${label}: duplicate id "${id}"`)
    seen.add(id)
  }
  for (const id of ids) {
    if (!seen.has(id)) errors.push(`${label}: missing id "${id}"`)
  }
}
