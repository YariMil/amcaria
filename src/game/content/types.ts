/**
 * Content record types: the typed shape of each file in `src/data` once the
 * content validator has checked it. JSON enters the program as `unknown`; only
 * `validateContent` turns it into these types.
 */
import type { BlocId, IssueId, RegionId, StateId } from '../core/ids.ts'
import type { Params } from './paramsSpec.ts'

export type { Params } from './paramsSpec.ts'

/** One of the nine issues (issues.json). Positions run from -100 to +100. */
export interface IssueRecord {
  id: IssueId
  name: string
  negativePole: string
  positivePole: string
}

/** One of the eight regions (regions.json, `regions`). */
export interface RegionRecord {
  id: RegionId
  name: string
  economicStory: string
  swingConflict: string
}

/** An undirected border between two regions, used for ad and visit spillover. */
export type RegionAdjacency = readonly [RegionId, RegionId]

/** One of the eighteen states (states.json). */
export interface StateRecord {
  id: StateId
  name: string
  region: RegionId
  electoralVotes: number
  /** Ad cost index; 1.0 is an average media market. */
  mediaCost: number
  /** Starting position on the tile-grid cartogram (0-based). */
  tile: { col: number; row: number }
  /** Local talking points that events can reference. */
  hooks: string[]
  /** Baseline population share of each bloc, in whole percent; sums to 100. */
  shares: Record<BlocId, number>
}

/** One of the twelve demographic blocs (demographics.json). */
export interface BlocRecord {
  id: BlocId
  name: string
  description: string
  /** Base turnout `t0`, a fraction. */
  baseTurnout: number
  /** Volatility `v`: how strongly campaign terms move this bloc. */
  volatility: number
  /** Key-demographic perk text; its mechanics are implemented in Step 3. */
  perk: string
  /** Ideal position on each issue, -100 to +100. */
  ideals: Record<IssueId, number>
  /** The bloc's three most important issues, most important first. */
  topIssues: readonly [IssueId, IssueId, IssueId]
}

/** All Step 1 content, validated and typed. */
export interface Content {
  params: Params
  issues: IssueRecord[]
  regions: RegionRecord[]
  adjacency: RegionAdjacency[]
  states: StateRecord[]
  blocs: BlocRecord[]
}
