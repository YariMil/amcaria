/**
 * The fixed id sets of the world of Amcaria (plan Sections 3 to 5).
 *
 * These are the keys the simulation indexes by (`Record<IssueId, number>` and
 * so on), so they live in code as string-literal unions. The JSON files in
 * `src/data` must use exactly these ids; the content validator checks that
 * every id here appears once and that no unknown id sneaks in.
 */

export const ISSUE_IDS = [
  'trade', 'taxes', 'labor', 'energy', 'tech', 'defense', 'social', 'federal', 'foreign',
] as const
export type IssueId = (typeof ISSUE_IDS)[number]

export const BLOC_IDS = [
  'vet', 'sbo', 'lbo', 'far', 'erw', 'ind', 'fsh', 'yth', 'tec', 'srv', 'ret', 'sub',
] as const
export type BlocId = (typeof BLOC_IDS)[number]

export const REGION_IDS = ['NA', 'CL', 'FR', 'SV', 'WP', 'CC', 'LA', 'DM'] as const
export type RegionId = (typeof REGION_IDS)[number]

export const STATE_IDS = [
  'andilan', 'seamarsh', 'connoly_bay',
  'coppervein', 'redmond',
  'haventill', 'autrogan', 'kettleman',
  'ludomia', 'solonia',
  'harlan', 'millonia',
  'new_corvana', 'alabaska',
  'isaacs_isles', 'cullen_cove',
  'northmoor', 'sandraska',
] as const
export type StateId = (typeof STATE_IDS)[number]

/** Size of the tile-grid cartogram (plan Section 3, "Map"). */
export const MAP_GRID = { columns: 8, rows: 5 } as const
