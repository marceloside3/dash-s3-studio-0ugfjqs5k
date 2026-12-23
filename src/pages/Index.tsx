import React, { useEffect, useState, useCallback } from 'react'
import pb from '@/lib/pocketbase/client'
import { useAuth } from '@/contexts/AuthContext'
import { useRealtime } from '@/hooks/use-realtime'
import type {
  DashboardMetrics,
  ClientRevenue,
  TeamOccupation,
  PipelineOpportunity,
  DashboardSettings,
} from '@/types/dashboard'
import { KpiCardsGrid } from '@/components/dashboard/KpiCardsGrid'
import { DashboardCharts } from '@/components/dashboard/DashboardCharts'
import { ClientsTable } from '@/components/dashboard/ClientsTable'
import { TeamTable } from '@/components/dashboard/TeamTable'
import { PipelineTable } from '@/components/dashboard/PipelineTable'
import { DeactivationModal } from '@/components/dashboard/DeactivationModal'
import { DeactivatedView } from '@/components/dashboard/DeactivatedView'
import { Button } from '@/components/ui/button'
import {
  LogOut,
  Power,
  RefreshCw,
  BarChart3,
  LineChart as LineChartIcon,
  Users,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { AnalyticalView } from '@/components/dashboard/AnalyticalView'
import { getWeeklySnapshots, triggerManualSnapshot } from '@/services/snapshots'
import type { WeeklySnapshot } from '@/types/dashboard'
import { carregarCaixa, calcularResumo, fluxosDe } from '@/services/caixa'

export default function Index() {
  const { logout } = useAuth()
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null)
  const [clients, setClients] = useState<ClientRevenue[]>([])
  const [team, setTeam] = useState<TeamOccupation[]>([])
  const [pipeline, setPipeline] = useState<PipelineOpportunity[]>([])
  const [settings, setSettings] = useState<DashboardSettings | null>(null)
  const [isDeactivated, setIsDeactivated] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [syncNotice, setSyncNotice] = useState<string | null>(null)
  // Caixa do DRE: saldo atual + projeção 30 dias. null = sem dados (sem sessão
  // DRE ou falha) — os cards exibem "—", nunca derrubam o painel.
  const [caixa, setCaixa] = useState<{ saldoAtual: number; projetado30: number } | null>(null)

  // Tabs: 'dashboard' (Visão Atual) vs 'analytical' (Histórico Analítico)
  const [activeTab, setActiveTab] = useState<'dashboard' | 'analytical'>('dashboard')
  const [snapshots, setSnapshots] = useState<WeeklySnapshot[]>([])
  const [loadingSnapshots, setLoadingSnapshots] = useState(false)
  const [syncingSnapshot, setSyncingSnapshot] = useState(false)
  const [snapshotNotice, setSnapshotNotice] = useState<string | null>(null)

  const loadSnapshotsData = useCallback(async () => {
    setLoadingSnapshots(true)
    try {
      const list = await getWeeklySnapshots()
      setSnapshots(list)
    } catch (err) {
      console.warn('Snapshots load warning:', err)
    } finally {
      setLoadingSnapshots(false)
    }
  }, [])

  const loadData = useCallback(async () => {
    try {
      // 1+2. Settings e Metrics em paralelo — SEMPRE disparam no carregamento.
      // (Antes, um retorno sem items deixava metrics === null e o painel
      // exibia R$ 0 em todos os cartões financeiros.)
      const [settingsRes, metricsRes, caixaRes] = await Promise.allSettled([
        pb.collection('dashboard_settings').getList<DashboardSettings>(1, 1),
        pb.collection('dashboard_metrics').getList<DashboardMetrics>(1, 1, {
          sort: '-created',
        }),
        // carregarCaixa() exige sessão DRE (garantirAuthDre lança sem ela) —
        // dentro do allSettled, rejeição vira cards com "—".
        carregarCaixa().then(({ itens, contas }) => calcularResumo(fluxosDe(itens), contas)),
      ])

      if (settingsRes.status === 'fulfilled' && settingsRes.value.items.length > 0) {
        const s = settingsRes.value.items[0]
        setSettings(s)
        setIsDeactivated(Boolean(s.deactivated))
      } else if (settingsRes.status === 'rejected') {
        console.warn('Settings load warning:', settingsRes.reason)
      }

      if (metricsRes.status === 'fulfilled' && metricsRes.value.items.length > 0) {
        setMetrics(metricsRes.value.items[0])
      } else if (metricsRes.status === 'rejected') {
        console.warn('Metrics load warning:', metricsRes.reason)
      }

      if (caixaRes.status === 'fulfilled') {
        setCaixa({ saldoAtual: caixaRes.value.saldoAtual, projetado30: caixaRes.value.projetado30 })
      } else {
        setCaixa(null)
        console.warn('Caixa load warning (sem sessão DRE?):', caixaRes.reason)
      }

      // 3. Clients
      try {
        const clientsRes = await pb.collection('clients_revenue').getFullList<ClientRevenue>({
          sort: 'order_index,created',
        })
        setClients(clientsRes)
      } catch (err) {
        console.warn('Clients load warning:', err)
      }

      // 4. Team
      try {
        const teamRes = await pb.collection('team_occupation').getFullList<TeamOccupation>({
          sort: 'order_index,created',
        })
        setTeam(teamRes)
      } catch (err) {
        console.warn('Team load warning:', err)
      }

      // 5. Pipeline
      try {
        const pipelineRes = await pb
          .collection('pipeline_opportunities')
          .getFullList<PipelineOpportunity>({
            sort: 'order_index,created',
          })
        setPipeline(pipelineRes)
      } catch (err) {
        console.warn('Pipeline load warning:', err)
      }

      // 6. Snapshots
      await loadSnapshotsData()
    } catch (err) {
      console.error('Error loading dashboard data:', err)
    } finally {
      setLoading(false)
    }
  }, [loadSnapshotsData])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Realtime subscription for weekly snapshots
  useRealtime<WeeklySnapshot>('weekly_snapshots', () => {
    loadSnapshotsData()
  })

  // Realtime subscription for settings (deactivated toggle)
  useRealtime<DashboardSettings>('dashboard_settings', (e) => {
    if (e.record) {
      setSettings(e.record)
      setIsDeactivated(Boolean(e.record.deactivated))
    }
  })

  // Realtime subscription for metrics
  useRealtime<DashboardMetrics>('dashboard_metrics', (e) => {
    if (e.record) {
      setMetrics(e.record)
    }
  })

  const handleTakeSnapshot = async () => {
    setSyncingSnapshot(true)
    setSnapshotNotice(null)
    try {
      const res = await triggerManualSnapshot()
      if (res && res.success) {
        setSnapshotNotice(
          `Foto semanal batida com sucesso! (${res.reference_label || res.week_key})`,
        )
        await loadSnapshotsData()
        setTimeout(() => setSnapshotNotice(null), 6000)
      } else {
        setSnapshotNotice('Aviso: ' + (res?.error || 'Não foi possível bater o snapshot agora.'))
      }
    } catch (err: any) {
      console.error('Snapshot trigger error:', err)
      const msg = err?.data?.error || err?.message || 'Falha ao gerar foto semanal.'
      setSnapshotNotice('Erro: ' + msg)
      setTimeout(() => setSnapshotNotice(null), 6000)
    } finally {
      setSyncingSnapshot(false)
    }
  }

  const handleManualSync = async () => {
    setSyncing(true)
    setSyncNotice(null)
    try {
      const res = await pb.send('/backend/v1/dashboard/sync-now', { method: 'POST' })
      if (res && res.success) {
        const countsInfo = res.counts
          ? ` (${res.counts.clients} clientes, ${res.counts.team} membros, ${res.counts.pipeline} oportunidades)`
          : ''
        setSyncNotice('Dados sincronizados com o Google Sheets!' + countsInfo)
        await loadData()
        setTimeout(() => setSyncNotice(null), 5000)
      } else {
        setSyncNotice('Aviso: ' + (res?.error || 'Não foi possível sincronizar agora.'))
      }
    } catch (err: any) {
      console.error('Manual sync error:', err)
      const msg = err?.data?.error || err?.message || 'Falha ao sincronizar dados da planilha.'
      setSyncNotice('Erro: ' + msg)
      setTimeout(() => setSyncNotice(null), 5000)
    } finally {
      setSyncing(false)
    }
  }

  const periodLabel = metrics?.period_label || 'Setembro 2026'
  const lastSyncDate = metrics?.synced_at
    ? new Date(metrics.synced_at).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#ededed]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#ea3d83] border-t-transparent animate-spin" />
          <span className="text-xs font-semibold tracking-wider text-[#5a5a5a] uppercase">
            Carregando indicadores...
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-dvh bg-[#ededed] pb-[60px]">
      <div className="max-w-[1320px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* TOP HEADER */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <div>
            <div className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#8a8a8a]">
              Governança, Operações & Finanças · {periodLabel}
            </div>
            <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-black mt-0.5">
              Side3 Studio · Painel Executivo
            </h1>
          </div>
          <div className="flex items-center gap-3 self-end sm:self-auto">
            <button
              onClick={logout}
              title="Sair do painel"
              className="text-[#8a8a8a] hover:text-black p-1 text-xs transition-colors flex items-center gap-1.5 border border-[#d8d8d8] bg-white px-2.5 py-1.5 shadow-sm"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="text-[10px] font-bold uppercase tracking-wider">Sair</span>
            </button>
            <div className="w-[38px] h-[38px] rounded-full bg-[#ea3d83] shrink-0 grid place-items-center text-white font-extrabold text-[14px] shadow-sm">
              S3
            </div>
          </div>
        </div>

        {/* TABS NAVIGATION & CONTROLS STRIP */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-[#d8d8d8]">
          {/* Tabs switch */}
          <div className="flex items-center gap-1 bg-[#e4e4e4] p-1 border border-[#d0d0d0]">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`flex items-center gap-2 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wider transition-all ${
                activeTab === 'dashboard'
                  ? 'bg-white text-black shadow-sm'
                  : 'text-[#6b6b6b] hover:text-black'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Painel Geral</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('analytical')}
              className={`flex items-center gap-2 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wider transition-all ${
                activeTab === 'analytical'
                  ? 'bg-white text-black shadow-sm'
                  : 'text-[#6b6b6b] hover:text-black'
              }`}
            >
              <LineChartIcon className="w-3.5 h-3.5 text-[#ea3d83]" />
              <span>Analítico & Histórico</span>
              {snapshots.length > 0 && (
                <span className="ml-1 text-[9px] font-black px-1.5 py-0.2 bg-[#ea3d83] text-white">
                  {snapshots.length}
                </span>
              )}
            </button>

            <Link
              to="/alocacao-do-time"
              className="flex items-center gap-2 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#6b6b6b] hover:text-black transition-all"
            >
              <Users className="w-3.5 h-3.5 text-[#ea3d83]" />
              <span>Alocação do Time</span>
            </Link>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
            {activeTab === 'dashboard' && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={syncing}
                onClick={handleManualSync}
                className="h-8 rounded-none border-[#d8d8d8] bg-white text-[10.5px] font-bold uppercase tracking-wider text-[#5a5a5a] hover:text-black hover:bg-[#fafafa]"
              >
                <RefreshCw className={`w-3 h-3 mr-1.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Sincronizando...' : 'Atualizar planilha'}
              </Button>
            )}

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setModalOpen(true)}
              className={`h-8 rounded-none border text-[10.5px] font-bold uppercase tracking-wider transition-colors ${
                isDeactivated
                  ? 'border-[#16a34a] text-[#16a34a] bg-green-50 hover:bg-green-100'
                  : 'border-[#d8d8d8] bg-white text-[#5a5a5a] hover:text-black hover:bg-[#fafafa]'
              }`}
            >
              <Power className="w-3 h-3 mr-1.5" />
              {isDeactivated ? 'Reativar painel' : 'Desativar painel'}
            </Button>
          </div>
        </div>

        {/* Sync status notice */}
        {syncNotice && (
          <div className="mb-6 p-3 bg-white border-l-4 border-l-[#ea3d83] border-[#d8d8d8] text-[11.5px] font-bold text-[#ea3d83] animate-fade-in shadow-sm">
            {syncNotice}
          </div>
        )}

        {/* MAIN BODY: Deactivated View vs Active Dashboard / Analytical */}
        {isDeactivated ? (
          <DeactivatedView onReactivateClick={() => setModalOpen(true)} />
        ) : activeTab === 'analytical' ? (
          <AnalyticalView
            snapshots={snapshots}
            loading={loadingSnapshots}
            syncingSnapshot={syncingSnapshot}
            onTakeSnapshot={handleTakeSnapshot}
            snapshotNotice={snapshotNotice}
          />
        ) : (
          <div className="animate-fade-in space-y-8">
            {/* KPI Cards (6 cards) */}
            <KpiCardsGrid metrics={metrics} team={team} caixa={caixa} />

            {/* Charts Grid */}
            <DashboardCharts clients={clients} team={team} />

            {/* Section 1: Clientes, Faturamento & Rentabilidade */}
            <ClientsTable clients={clients} />

            {/* Section 2: Equipe, Capacidade & Ocupação Calibrada */}
            <TeamTable team={team} />

            {/* Section 3: Pipeline Comercial & Projeção */}
            <PipelineTable pipeline={pipeline} />
          </div>
        )}

        {/* FOOTER */}
        <footer className="mt-10 pt-5 border-t border-[#d8d8d8] text-center space-y-1.5">
          <div className="text-[11px] text-[#8a8a8a] uppercase tracking-[0.08em] font-semibold">
            Side3 Studio · Governança, Capacidade & Operações · Relatório atualizado semanalmente
          </div>
          {lastSyncDate && (
            <div className="text-[10px] text-[#a0a0a0] font-medium">
              Atualizado em {lastSyncDate} via Google Sheets
            </div>
          )}
        </footer>
      </div>

      {/* Deactivation / Reactivation Modal */}
      <DeactivationModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        currentDeactivated={isDeactivated}
        onSuccess={(newState) => {
          setIsDeactivated(newState)
          if (settings) {
            setSettings({ ...settings, deactivated: newState })
          }
        }}
      />
    </div>
  )
}
