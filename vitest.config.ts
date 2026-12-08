import { defineConfig } from 'vitest/config'

// Game-logic tests run in plain Node (no DOM, no Worker runtime), which enforces
// the plan's rule that src/game never depends on the browser or Cloudflare.
// Worker tests (@cloudflare/vitest-pool-workers) and UI tests (DOM environment)
// are added as separate Vitest projects when Steps 5 and 13 need them.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
  },
})
