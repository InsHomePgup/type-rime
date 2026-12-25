export interface DrillProgressRecord {
  presetId: string
  runs: number
  fullPackRuns: number
  totalChars: number
  bestCpm: number
  bestAccuracy: number
  lastCpm: number
  lastAccuracy: number
  lastPracticedAt: number
}

export interface DrillRunSummary {
  presetId: string
  cpm: number
  accuracy: number
  completedCount: number
  isFullPack: boolean
  now?: number
}

export const DRILL_MASTERY_TARGET = {
  minCpm: 35,
  minAccuracy: 96,
} as const

export function isDrillMastered(record: DrillProgressRecord | undefined): boolean {
  return Boolean(
    record
    && record.runs >= 1
    && record.bestCpm >= DRILL_MASTERY_TARGET.minCpm
    && record.bestAccuracy >= DRILL_MASTERY_TARGET.minAccuracy,
  )
}

export function mergeDrillRun(
  prev: DrillProgressRecord | undefined,
  run: DrillRunSummary,
): { next: DrillProgressRecord, isNewBestCpm: boolean } {
  const timestamp = run.now ?? Date.now()
  const isNewBestCpm = Boolean(prev && run.cpm > prev.bestCpm)

  const next: DrillProgressRecord = {
    presetId: run.presetId,
    runs: (prev?.runs ?? 0) + 1,
    fullPackRuns: (prev?.fullPackRuns ?? 0) + (run.isFullPack ? 1 : 0),
    totalChars: (prev?.totalChars ?? 0) + Math.max(0, run.completedCount),
    bestCpm: Math.max(prev?.bestCpm ?? 0, run.cpm),
    bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, run.accuracy),
    lastCpm: run.cpm,
    lastAccuracy: run.accuracy,
    lastPracticedAt: timestamp,
  }

  return { next, isNewBestCpm }
}
