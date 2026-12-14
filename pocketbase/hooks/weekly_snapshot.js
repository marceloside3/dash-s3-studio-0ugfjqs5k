// Weekly snapshot automation and manual trigger
// Cron runs every Monday at 06:00 UTC ('0 6 * * 1')
// Takes a static snapshot of current dashboard data (dashboard_metrics, clients_revenue, team_occupation, pipeline_opportunities)
// Stores record in weekly_snapshots collection with week_key idempotency (YYYY-Www)

cronAdd('weekly_dashboard_snapshot', '0 6 * * 1', () => {
  try {
    const now = new Date()

    // Calculate ISO Week and Year inline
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

    // Formatter for reference label e.g. "Semana 40 · Out 2026"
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
      const metricsList = $app.findRecordsByFilter('dashboard_metrics', '', '-created', 1, 0)
      if (metricsList && metricsList.length > 0) {
        metrics = metricsList[0]
      }
    } catch (e) {
      console.log('[WeeklySnapshot] Failed to fetch metrics:', e)
    }

    // Fetch all clients_revenue
    const allClients = $app.findRecordsByFilter(
      'clients_revenue',
      '',
      'order_index,created',
      200,
      0,
    )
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

    // Fetch all team_occupation
    const allTeam = $app.findRecordsByFilter('team_occupation', '', 'order_index,created', 200, 0)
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

    // Fetch all pipeline_opportunities
    const allPipe = $app.findRecordsByFilter(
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

    // Resolve KPIs from metrics or fallback to sums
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

    // Always create a brand-new distinct snapshot record to preserve full historical evolution
    const col = $app.findCollectionByNameOrId('weekly_snapshots')
    const snapshotRec = new Record(col)
    snapshotRec.set('week_key', weekKey)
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
    snapshotRec.set('source', 'scheduled_cron')

    $app.save(snapshotRec)
    console.log(
      '[WeeklySnapshot] New snapshot created successfully for week:',
      weekKey,
      'ID:',
      snapshotRec.id,
    )
  } catch (err) {
    console.log('[WeeklySnapshot] Error executing scheduled snapshot:', err)
  }
})

// Manual snapshot endpoint for authenticated triggers
routerAdd(
  'POST',
  '/backend/v1/dashboard/snapshot-now',
  (e) => {
    try {
      const now = new Date()

      // Calculate ISO Week and Year inline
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

      let metrics = null
      try {
        const metricsList = $app.findRecordsByFilter('dashboard_metrics', '', '-created', 1, 0)
        if (metricsList && metricsList.length > 0) {
          metrics = metricsList[0]
        }
      } catch (errMetrics) {
        console.log('[SnapshotNow] Failed to fetch metrics:', errMetrics)
      }

      const allClients = $app.findRecordsByFilter(
        'clients_revenue',
        '',
        'order_index,created',
        200,
        0,
      )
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

      const allTeam = $app.findRecordsByFilter('team_occupation', '', 'order_index,created', 200, 0)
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

      const allPipe = $app.findRecordsByFilter(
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

      // Always create a brand-new distinct snapshot record (never overwrite or replace previous ones)
      const col = $app.findCollectionByNameOrId('weekly_snapshots')
      const snapshotRec = new Record(col)
      snapshotRec.set('week_key', weekKey)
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
      snapshotRec.set('source', 'manual_trigger')

      $app.save(snapshotRec)
      console.log(
        '[SnapshotNow] New manual snapshot created successfully:',
        snapshotRec.id,
        'for week:',
        weekKey,
      )

      return e.json(200, {
        success: true,
        isNew: true,
        week_key: weekKey,
        reference_label: referenceLabel,
        snapshot_id: snapshotRec.id,
        snapshot_date: now.toISOString(),
        monthly_revenue: monthlyRevenue,
        total_cost: totalCost,
        ebitda_margin: ebitdaMargin,
        net_margin_value: netMarginVal,
        team_occupation_pct: teamOccupationPct,
        active_contracts_count: finalActiveContracts,
        team_members_count: teamSummary.length,
      })
    } catch (err) {
      console.log('[SnapshotNow] Error taking manual snapshot:', err)
      return e.json(500, { error: 'Erro ao gerar snapshot: ' + String(err) })
    }
  },
  // Sessão individual do DRE (JWT próprio, sub = dre_usuarios). O
  // $apis.requireAuth() nativo não reconhece esse token — validação manual
  // no formato que o JS SDK envia (token cru, sem "Bearer ").
  (e) => {
    const DRE_JWT_SECRET = $os.getenv('DRE_JWT_SECRET') || 'side3-dre-gerencial-v1'
    const header = String(e.request.header.get('Authorization') || '')
    const t = header.trim()
    const raw = t.startsWith('Bearer ') ? t.slice(7).trim() : t.indexOf(' ') === -1 ? t : ''
    if (!raw) {
      return e.json(401, { error: 'Sessão do DRE necessária' })
    }
    try {
      const payload = $security.parseJWT(raw, DRE_JWT_SECRET)
      if (!payload || !payload.sub || !payload.exp || payload.exp * 1000 < Date.now()) {
        return e.json(401, { error: 'Sessão do DRE necessária' })
      }
      e.next()
    } catch (_) {
      return e.json(401, { error: 'Sessão do DRE necessária' })
    }
  },
)
