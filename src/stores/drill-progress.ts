import type { DrillProgressRecord, DrillRunSummary } from '@/engine/progress'
import { mergeDrillRun } from '@/engine/progress'

export const useDrillProgressStore = defineStore('drill-progress', () => {
  const records = useStorage<Record<string, DrillProgressRecord>>(
    'type-rime:drill-progress:v1',
    {},
    localStorage,
    { mergeDefaults: true },
  )

  function getRecord(presetId: string): DrillProgressRecord | undefined {
    return records.value[presetId]
  }

  function recordRun(run: DrillRunSummary): { next: DrillProgressRecord, isNewBestCpm: boolean } {
    const result = mergeDrillRun(records.value[run.presetId], run)
    records.value = {
      ...records.value,
      [run.presetId]: result.next,
    }
    return result
  }

  function clearAll(): void {
    records.value = {}
  }

  return {
    records,
    getRecord,
    recordRun,
    clearAll,
  }
})
