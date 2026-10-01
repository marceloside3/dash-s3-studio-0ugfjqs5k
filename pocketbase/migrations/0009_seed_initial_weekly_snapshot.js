migrate(
  (app) => {
    // 0009: Seed initial weekly snapshot from current live data so the Analytical tab is immediately populated
    const now = new Date()

    // Calculate ISO Week and Year
    const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
    const dayNr = (target.getUTCDay() + 6) % 7
    target.setUTCDate(target.getUTCDate() - dayNr + 3)
    const firstThursday = target.getTime()
    target.setUTCMonth(0, 1)
    if (target.getUTCDay() !== 4) {
      target.setUTCMonth(0, 1 + ((4 - target.getUTCDay() + 7) % 7))
    }
    const weekNumber = 1 + Math.ceil((firstThursday - target.getTime()) / 604800000)
    const isoYear = new Date(firstThursday).getUTCFullYear()
    const weekKey = isoYear + '-W' + (weekNumber < 10 ? '0' + weekNumber : weekNumber)

    const months = [
      'Jan',
      'Fev',
      'Mar',
      'Abr',
      'Mai',
      'Jun',
      'Jul',
      'Ago',
      'Set',
      'Out',
      'Nov',
      'Dez',
    ]
    const referenceLabel =
      'Semana ' +
      (weekNumber < 10 ? '0' + weekNumber : weekNumber) +
      ' · ' +
      months[now.getUTCMonth()] +
      ' ' +
      isoYear

    // Fetch latest dashboard_metrics
    let metrics = null
    try {
      const metricsList = app.findRecordsByFilter('dashboard_metrics', '', '-created', 1, 0)
      if (metricsList && metricsList.length > 0) {
        metrics = metricsList[0]
      }
    } catch (_) {}

    const allClients = app.findRecordsByFilter('clients_revenue', '', 'order_index,created', 200, 0)
    const clientsSummary = []
    let activeClientsCount = 0
    for (let i = 0; i < allClients.length; i++) {
      const c = allClients[i]
      const status = c.getString('status')
      const rev = c.getFloat('revenue') || 0
      const cost = c.getFloat('allocated_cost') || 0
      const margin = c.getFloat('margin_amount') || rev - cost
      const marginPct = c.getFloat('margin_pct') || (rev > 0 ? (margin / rev) * 100 : 0)
      const hours = c.getFloat('hours_month') || 0
      if (status === 'Ativo') {
        activeClientsCount++
      }
      clientsSummary.push({
        client: c.getString('client'),
        scope: c.getString('scope'),
        revenue: rev,
        allocated_cost: cost,
        margin_amount: margin,
        margin_pct: marginPct,
        hours_month: hours,
        status: status,
      })
    }

    const allTeam = app.findRecordsByFilter('team_occupation', '', 'order_index,created', 200, 0)
    const teamSummary = []
    let totalAllocHours = 0
    let totalCapHours = 0
    let totalSalaries = 0
    for (let i = 0; i < allTeam.length; i++) {
      const t = allTeam[i]
      const cap = t.getFloat('capacity_hours') || 0
      const alloc = t.getFloat('allocated_hours') || 0
      const salary = t.getFloat('salary') || 0
      const occPct = t.getFloat('occupation_pct') || (cap > 0 ? (alloc / cap) * 100 : 0)
      totalAllocHours += alloc
      totalCapHours += cap
      totalSalaries += salary
      teamSummary.push({
        member: t.getString('member'),
        role: t.getString('role'),
        bond_type: t.getString('bond_type'),
        salary: salary,
        capacity_hours: cap,
        allocated_hours: alloc,
        occupation_pct: occPct,
        status: t.getString('status'),
      })
    }

    const allPipe = app.findRecordsByFilter(
      'pipeline_opportunities',
      '',
      'order_index,created',
      200,
      0,
    )
    const pipelineSummary = []
    let totalPipeVal = 0
    let totalPipeWeighted = 0
    for (let i = 0; i < allPipe.length; i++) {
      const p = allPipe[i]
      const fVal = p.getFloat('forecast_value') || 0
      const wVal = p.getFloat('weighted_value') || 0
      totalPipeVal += fVal
      totalPipeWeighted += wVal
      pipelineSummary.push({
        opportunity: p.getString('opportunity'),
        stage: p.getString('stage'),
        forecast_value: fVal,
        probability_pct: p.getFloat('probability_pct') || 0,
        weighted_value: wVal,
        forecast_date: p.getString('forecast_date'),
        estimated_hours: p.getString('estimated_hours'),
      })
    }

    const monthlyRevenue = metrics
      ? metrics.getFloat('monthly_revenue')
      : clientsSummary.reduce((acc, c) => (c.status === 'Ativo' ? acc + c.revenue : acc), 0)
    const totalCost = metrics ? metrics.getFloat('total_cost') : totalSalaries + 6125
    const ebitdaMargin = metrics ? metrics.getFloat('ebitda_margin') : monthlyRevenue - totalCost
    const netMarginVal = metrics
      ? metrics.getFloat('net_margin_value')
      : Math.round(ebitdaMargin - monthlyRevenue * 0.1633)
    const netMarginPct = metrics
      ? metrics.getFloat('net_margin_pct')
      : monthlyRevenue > 0
        ? (netMarginVal / monthlyRevenue) * 100
        : 28.3
    const teamHoursAllocated = metrics
      ? metrics.getFloat('team_hours_allocated')
      : Math.round(totalAllocHours)
    const teamHoursCapacity = metrics
      ? metrics.getFloat('team_hours_capacity')
      : Math.round(totalCapHours)
    const teamOccupationPct = metrics
      ? metrics.getFloat('team_occupation_pct')
      : totalCapHours > 0
        ? (totalAllocHours / totalCapHours) * 100
        : 0
    const weightedPipeline = metrics
      ? metrics.getFloat('weighted_pipeline')
      : Math.round(totalPipeWeighted)
    const pipelineTotalValue = metrics
      ? metrics.getFloat('pipeline_total_value')
      : Math.round(totalPipeVal)
    const finalActiveContracts = metrics
      ? metrics.getInt('active_contracts_count') || activeClientsCount
      : activeClientsCount

    let snapshotRec = null
    try {
      snapshotRec = app.findFirstRecordByData('weekly_snapshots', 'week_key', weekKey)
    } catch (_) {
      const col = app.findCollectionByNameOrId('weekly_snapshots')
      snapshotRec = new Record(col)
      snapshotRec.set('week_key', weekKey)
    }

    snapshotRec.set('year', isoYear)
    snapshotRec.set('week_number', weekNumber)
    snapshotRec.set('reference_label', referenceLabel)
    snapshotRec.set('snapshot_date', now.toISOString())
    snapshotRec.set('monthly_revenue', monthlyRevenue)
    snapshotRec.set('total_cost', totalCost)
    snapshotRec.set('ebitda_margin', ebitdaMargin)
    snapshotRec.set('net_margin_value', netMarginVal)
    snapshotRec.set('net_margin_pct', netMarginPct)
    snapshotRec.set('team_hours_allocated', teamHoursAllocated)
    snapshotRec.set('team_hours_capacity', teamHoursCapacity)
    snapshotRec.set('team_occupation_pct', teamOccupationPct)
    snapshotRec.set('weighted_pipeline', weightedPipeline)
    snapshotRec.set('pipeline_total_value', pipelineTotalValue)
    snapshotRec.set('active_contracts_count', finalActiveContracts)
    snapshotRec.set('team_members_count', teamSummary.length)
    snapshotRec.set('clients_summary', clientsSummary)
    snapshotRec.set('team_summary', teamSummary)
    snapshotRec.set('pipeline_summary', pipelineSummary)
    snapshotRec.set('source', 'seed_initial')

    app.save(snapshotRec)
  },
  (app) => {
    try {
      const records = app.findRecordsByFilter(
        'weekly_snapshots',
        "source='seed_initial'",
        '-created',
        50,
        0,
      )
      for (const rec of records) {
        app.delete(rec)
      }
    } catch (_) {}
  },
)
