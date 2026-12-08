import { describe, expect, it } from 'vitest'
import { SCHEMA_VERSION } from '../src/game/core/version.ts'

// Placeholder for Step 0: proves Vitest runs TypeScript and can import game code
// from a plain Node environment. Real simulation tests arrive in Step 2.
describe('scaffold', () => {
  it('loads game code without a browser', () => {
    expect(SCHEMA_VERSION).toBe(1)
  })
})
