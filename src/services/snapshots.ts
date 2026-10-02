import pb from '@/lib/pocketbase/client'
import type { WeeklySnapshot } from '@/types/dashboard'

export interface ManualSnapshotResponse {
  success: boolean
  isNew?: boolean
  week_key?: string
  reference_label?: string
  snapshot_id?: string
  snapshot_date?: string
  monthly_revenue?: number
  total_cost?: number
  ebitda_margin?: number
  net_margin_value?: number
  team_occupation_pct?: number
  active_contracts_count?: number
  team_members_count?: number
  error?: string
}

/**
 * Fetches all weekly snapshots ordered by snapshot_date descending (newest first).
 */
export async function getWeeklySnapshots(): Promise<WeeklySnapshot[]> {
  try {
    return await pb.collection('weekly_snapshots').getFullList<WeeklySnapshot>({
      sort: '-snapshot_date,-created',
    })
  } catch (err) {
    console.error('Error fetching weekly snapshots:', err)
    return []
  }
}

/**
 * Triggers an immediate static snapshot of current dashboard data on the backend.
 */
export async function triggerManualSnapshot(): Promise<ManualSnapshotResponse> {
  const res = await pb.send<ManualSnapshotResponse>('/backend/v1/dashboard/snapshot-now', {
    method: 'POST',
  })
  return res
}
