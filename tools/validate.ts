/**
 * Content validator CLI: `npm run validate`.
 *
 * Loads every data file, runs the shared validator and prints either a short
 * summary or every error found. Exits with code 1 on errors so it can gate CI.
 */
import { validateContent } from '../src/game/content/validate.ts'
import { loadRawContent } from './loadContent.ts'

const result = validateContent(loadRawContent())

if (result.ok) {
  const { states, regions, blocs, issues, params } = result.content
  const totalEv = states.reduce((sum, state) => sum + state.electoralVotes, 0)
  console.log('Content OK')
  console.log(`  ${issues.length} issues, ${blocs.length} blocs, ${regions.length} regions, ${states.length} states`)
  console.log(`  ${totalEv} electoral votes, ${params.electoral.votesToWin} to win`)
} else {
  console.error(`Content has ${result.errors.length} error(s):`)
  for (const error of result.errors) console.error(`  - ${error}`)
  process.exitCode = 1
}
