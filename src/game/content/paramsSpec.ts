/**
 * Shape and sanity ranges for `src/data/params.json`.
 *
 * This one table is the single source of truth for params: the validator walks
 * it to check that every group and key exists and is a number in range, and the
 * `Params` type is derived from it, so adding a tunable here makes it both
 * required in the JSON and available (typed) to the sim. The ranges are wide
 * guard rails that catch typos (a 90 where 0.90 was meant), not balance targets.
 */

interface NumberRule {
  min: number
  max: number
  integer?: boolean
}

const fraction: NumberRule = { min: 0, max: 1 }
const int = (min: number, max: number): NumberRule => ({ min, max, integer: true })
const num = (min: number, max: number): NumberRule => ({ min, max })

export const PARAMS_SPEC = {
  electoral: {
    totalElectoralVotes: int(1, 1000),
    votesToWin: int(1, 1000),
    votersPerElectoralVote: int(1, 10_000_000),
    generalElectionWeeks: int(1, 52),
  },
  issueWeights: { first: fraction, second: fraction, third: fraction },
  clarity: {
    slider: fraction, foundingPlank: fraction, outline: fraction, plan: fraction, signature: fraction,
  },
  keyBloc: {
    coreBonus: num(0, 50),
    adCostDiscount: fraction,
    contestedPlankGap: num(0, 200),
    contestedPlankPenalty: num(0, 50),
  },
  support: {
    policyWeight: num(0, 500),
    logisticScale: num(1, 100),
    credibilityCoefficient: num(0, 5),
    momentumCoefficient: num(0, 5),
    homeStateBonus: num(0, 50),
    homeRegionBonus: num(0, 50),
    runningMateHomeBonus: num(0, 50),
  },
  momentum: { decay: fraction, bandwagonCoefficient: num(0, 5), min: num(-100, 0), max: num(0, 100) },
  ads: {
    amplitude: num(0, 100),
    scale: num(0.1, 100),
    attackAmplitude: num(0, 100),
    retention: fraction,
    fieldOfficeReductionPerLevel: fraction,
  },
  decay: { buzzRetention: fraction, eventRetention: fraction },
  turnout: {
    fieldOfficePerLevel: fraction,
    enthusiasmCoefficient: fraction,
    enthusiasmCap: num(0, 100),
    keyBlocBonus: fraction,
    min: fraction,
    max: fraction,
  },
  undecided: {
    floor: fraction,
    startExtra: fraction,
    electionDay: fraction,
    breakPerEdgePoint: fraction,
    breakMin: fraction,
    breakMax: fraction,
    retireeBreakBonus: fraction,
  },
  noise: {
    electionNational: num(0, 20),
    electionState: num(0, 20),
    statePoll: num(0, 20),
    nationalPoll: num(0, 20),
    crosstab: num(0, 20),
    dataGuruScale: fraction,
    dataGuruInternal: num(0, 20),
  },
  swingProfile: {
    shareJitterSd: fraction,
    shareJitterClamp: fraction,
    moodSd: num(0, 20),
    moodClamp: num(0, 20),
    salienceMin: num(0, 2),
    salienceMax: num(0, 2),
    closeMargin: num(0, 50),
    leanMargin: num(0, 50),
    minCloseStates: int(0, 18),
    maxCloseStates: int(0, 18),
    minLeanStates: int(0, 18),
  },
} satisfies Record<string, Record<string, NumberRule>>

/** Every tunable number, grouped as in params.json; all values are numbers. */
export type Params = {
  readonly [Group in keyof typeof PARAMS_SPEC]: {
    readonly [Key in keyof (typeof PARAMS_SPEC)[Group]]: number
  }
}
