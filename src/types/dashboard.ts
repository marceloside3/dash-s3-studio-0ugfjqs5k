import type { RecordModel } from 'pocketbase'

export interface DashboardSettings extends RecordModel {
  deactivated: boolean
  updated_by?: string
}

export interface DashboardMetrics extends RecordModel {
  monthly_revenue: number
  total_cost: number
  ebitda_margin: number
  net_margin_value: number
  net_margin_pct: number
  team_hours_allocated: number
  team_hours_capacity: number
  team_occupation_pct: number
  weighted_pipeline: number
  pipeline_total_value: number
  active_contracts_count?: number
  period_label: string
  synced_at: string
}

export interface ClientRevenue extends RecordModel {
  client: string
  scope: string
  revenue: number
  hours_month: number
  allocated_cost: number
  margin_amount: number
  margin_pct: number
  status: 'Ativo' | 'Pausado' | string
  order_index?: number
  extra_fields?: Record<string, string | number>
}

export interface TeamOccupation extends RecordModel {
  member: string
  role: string
  bond_type: string
  salary: number
  capacity_hours: number
  hourly_cost: number
  allocated_hours: number
  occupation_pct: number
  status: 'Sobrecarga' | 'Disponível' | 'Equilibrado' | string
  order_index?: number
  extra_fields?: Record<string, string | number>
}

export interface PipelineOpportunity extends RecordModel {
  opportunity: string
  stage: string
  forecast_value: number
  probability_pct: number
  weighted_value: number
  forecast_date: string
  estimated_hours: string
  order_index?: number
  extra_fields?: Record<string, string | number>
}

export interface ClientSnapshotItem {
  client: string
  scope: string
  revenue: number
  allocated_cost: number
  margin_amount: number
  margin_pct: number
  hours_month: number
  status: string
}

export interface TeamAllocationRecord {
  id: string
  member: string
  client: string
  hours: number
  order_index: number
  client_order: number
  created: string
  updated: string
  collectionId?: string
  collectionName?: string
}

export interface TeamSnapshotItem {
  member: string
  role: string
  bond_type: string
  salary: number
  capacity_hours: number
  allocated_hours: number
  occupation_pct: number
  status: string
}

export interface PipelineSnapshotItem {
  opportunity: string
  stage: string
  forecast_value: number
  probability_pct: number
  weighted_value: number
  forecast_date?: string
  estimated_hours?: string
}

export interface WeeklySnapshot extends RecordModel {
  week_key: string
  year: number
  week_number: number
  reference_label: string
  snapshot_date: string
  monthly_revenue: number
  total_cost: number
  ebitda_margin: number
  net_margin_value: number
  net_margin_pct: number
  team_hours_allocated: number
  team_hours_capacity: number
  team_occupation_pct: number
  weighted_pipeline: number
  pipeline_total_value: number
  active_contracts_count: number
  team_members_count: number
  clients_summary?: ClientSnapshotItem[]
  team_summary?: TeamSnapshotItem[]
  pipeline_summary?: PipelineSnapshotItem[]
  source?: string
}
