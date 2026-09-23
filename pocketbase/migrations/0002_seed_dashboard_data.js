migrate(
  (app) => {
    // 1. Seed initial admin user: lucas.santos@roteart.com.br / Skip@Pass
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    try {
      app.findAuthRecordByEmail('_pb_users_auth_', 'lucas.santos@roteart.com.br')
    } catch (_) {
      const userRecord = new Record(users)
      userRecord.setEmail('lucas.santos@roteart.com.br')
      userRecord.setPassword('Skip@Pass')
      userRecord.setVerified(true)
      userRecord.set('name', 'Lucas Santos')
      app.save(userRecord)
    }

    // 2. Seed dashboard_settings (single record, hashed password for S3-Gov*2026)
    const settingsCol = app.findCollectionByNameOrId('dashboard_settings')
    try {
      const existing = app.findRecordsByFilter('dashboard_settings', '', '', 1, 0)
      if (!existing || existing.length === 0) {
        const s = new Record(settingsCol)
        s.set('deactivated', false)
        // Hash of "S3-Gov*2026" using sha256
        s.set('deactivate_password_hash', $security.sha256('S3-Gov*2026'))
        s.set('updated_by', 'system')
        app.save(s)
      }
    } catch (_) {}

    // 3. Seed dashboard_metrics
    const metricsCol = app.findCollectionByNameOrId('dashboard_metrics')
    try {
      const existing = app.findRecordsByFilter('dashboard_metrics', '', '', 1, 0)
      if (!existing || existing.length === 0) {
        const m = new Record(metricsCol)
        m.set('monthly_revenue', 74200)
        m.set('total_cost', 40525)
        m.set('ebitda_margin', 33675)
        m.set('net_margin_value', 21000)
        m.set('net_margin_pct', 28.3)
        m.set('team_hours_allocated', 683)
        m.set('team_hours_capacity', 1312)
        m.set('team_occupation_pct', 52.0)
        m.set('weighted_pipeline', 50670)
        m.set('pipeline_total_value', 104500)
        m.set('active_contracts_count', 7)
        m.set('period_label', 'Setembro 2026')
        m.set('synced_at', new Date().toISOString())
        app.save(m)
      }
    } catch (_) {}

    // 4. Seed clients_revenue
    const clientsCol = app.findCollectionByNameOrId('clients_revenue')
    try {
      const existing = app.findRecordsByFilter('clients_revenue', '', '', 1, 0)
      if (!existing || existing.length === 0) {
        const clientsData = [
          {
            client: 'Tachyonix',
            scope: 'Growth, Founder-Led, Podcast, Vídeo, Social & TI',
            revenue: 25000,
            hours_month: 239.0,
            allocated_cost: 9802.35,
            margin_amount: 15197.65,
            margin_pct: 60.8,
            status: 'Ativo',
            order_index: 1,
          },
          {
            client: 'Kidszone',
            scope: 'Social Media, Vídeos Reels, Criativos & TI',
            revenue: 25000,
            hours_month: 88.0,
            allocated_cost: 4093.85,
            margin_amount: 20906.15,
            margin_pct: 83.6,
            status: 'Ativo',
            order_index: 2,
          },
          {
            client: 'Província',
            scope: 'Social Media, Materiais Extras & Atendimento',
            revenue: 7500,
            hours_month: 50.0,
            allocated_cost: 2420.92,
            margin_amount: 5079.08,
            margin_pct: 67.7,
            status: 'Ativo',
            order_index: 3,
          },
          {
            client: 'Deepsoft',
            scope: 'Social Media, ABM / Social Selling & TI',
            revenue: 5200,
            hours_month: 111.7,
            allocated_cost: 4172.08,
            margin_amount: 1027.92,
            margin_pct: 19.8,
            status: 'Ativo',
            order_index: 4,
          },
          {
            client: 'Peri',
            scope: 'Social Media, Artes Paralelas & Atendimento Site3',
            revenue: 5000,
            hours_month: 84.0,
            allocated_cost: 3230.89,
            margin_amount: 1769.11,
            margin_pct: 35.4,
            status: 'Ativo',
            order_index: 5,
          },
          {
            client: 'Padoca',
            scope: 'Escopo pontual / Fee de transição',
            revenue: 3500,
            hours_month: 0.0,
            allocated_cost: 0.0,
            margin_amount: 3500.0,
            margin_pct: 100.0,
            status: 'Ativo',
            order_index: 6,
          },
          {
            client: 'B4',
            scope: 'Gestão de Tráfego Pago, Criativos & Vídeos Apoio',
            revenue: 3000,
            hours_month: 57.0,
            allocated_cost: 2806.1,
            margin_amount: 193.9,
            margin_pct: 6.5,
            status: 'Ativo',
            order_index: 7,
          },
          {
            client: 'Side3 Studio',
            scope: 'Marca Própria / Estratégia Interna',
            revenue: 0,
            hours_month: 0.0,
            allocated_cost: 0.0,
            margin_amount: 0.0,
            margin_pct: 0.0,
            status: 'Pausado',
            order_index: 8,
          },
        ]
        for (const item of clientsData) {
          const r = new Record(clientsCol)
          for (const [k, v] of Object.entries(item)) {
            r.set(k, v)
          }
          app.save(r)
        }
      }
    } catch (_) {}

    // 5. Seed team_occupation
    const teamCol = app.findCollectionByNameOrId('team_occupation')
    try {
      const existing = app.findRecordsByFilter('team_occupation', '', '', 1, 0)
      if (!existing || existing.length === 0) {
        const teamData = [
          {
            member: 'Lucas Santos',
            role: 'Operações / Estratégia / Growth',
            bond_type: 'Sócio',
            salary: 12000,
            capacity_hours: 160,
            hourly_cost: 75.0,
            allocated_hours: 202.0,
            occupation_pct: 126.3,
            status: 'Sobrecarga',
            order_index: 1,
          },
          {
            member: 'Natália Oliveira',
            role: 'Criação & Design Gráfico',
            bond_type: 'Time interno',
            salary: 2000,
            capacity_hours: 160,
            hourly_cost: 12.5,
            allocated_hours: 105.0,
            occupation_pct: 65.6,
            status: 'Disponível',
            order_index: 2,
          },
          {
            member: 'EM CONTRATAÇÃO',
            role: 'Atendimento / CS (Alinhamentos)',
            bond_type: 'Vaga',
            salary: 3000,
            capacity_hours: 160,
            hourly_cost: 18.75,
            allocated_hours: 100.0,
            occupation_pct: 62.5,
            status: 'Disponível',
            order_index: 3,
          },
          {
            member: 'Bruno',
            role: 'Edição de Vídeo & Motion',
            bond_type: 'Time interno',
            salary: 4800,
            capacity_hours: 112,
            hourly_cost: 42.86,
            allocated_hours: 62.0,
            occupation_pct: 55.4,
            status: 'Disponível',
            order_index: 4,
          },
          {
            member: 'Yuri',
            role: 'Criação & Design Gráfico',
            bond_type: 'Time interno',
            salary: 3100,
            capacity_hours: 160,
            hourly_cost: 19.38,
            allocated_hours: 56.0,
            occupation_pct: 35.0,
            status: 'Disponível',
            order_index: 5,
          },
          {
            member: 'Luciana Sendyk',
            role: 'Redação & Copywriting',
            bond_type: 'Time interno',
            salary: 2000,
            capacity_hours: 80,
            hourly_cost: 25.0,
            allocated_hours: 54.0,
            occupation_pct: 67.5,
            status: 'Disponível',
            order_index: 6,
          },
          {
            member: 'Gabriel',
            role: 'Criação & Design Gráfico',
            bond_type: 'Time interno',
            salary: 3000,
            capacity_hours: 160,
            hourly_cost: 18.75,
            allocated_hours: 52.0,
            occupation_pct: 32.5,
            status: 'Disponível',
            order_index: 7,
          },
          {
            member: 'Wesley',
            role: 'Desenvolvedor / TI',
            bond_type: 'Time interno',
            salary: 1500,
            capacity_hours: 160,
            hourly_cost: 9.38,
            allocated_hours: 30.0,
            occupation_pct: 18.8,
            status: 'Disponível',
            order_index: 8,
          },
          {
            member: 'Natalia Botelho',
            role: 'SDR / BDR / Social Selling',
            bond_type: 'Time interno',
            salary: 3000,
            capacity_hours: 160,
            hourly_cost: 18.75,
            allocated_hours: 21.7,
            occupation_pct: 13.6,
            status: 'Disponível',
            order_index: 9,
          },
          {
            member: 'Beatriz (parceira)',
            role: 'Edição de Vídeo (Apoio B4)',
            bond_type: 'Parceiro',
            salary: 0,
            capacity_hours: 0,
            hourly_cost: 0,
            allocated_hours: 0,
            occupation_pct: 0,
            status: 'Disponível',
            order_index: 10,
          },
          {
            member: 'Bianca (parceira)',
            role: 'Apoio Geral / Operação',
            bond_type: 'Parceiro',
            salary: 0,
            capacity_hours: 0,
            hourly_cost: 0,
            allocated_hours: 0,
            occupation_pct: 0,
            status: 'Disponível',
            order_index: 11,
          },
        ]
        for (const item of teamData) {
          const r = new Record(teamCol)
          for (const [k, v] of Object.entries(item)) {
            r.set(k, v)
          }
          app.save(r)
        }
      }
    } catch (_) {}

    // 6. Seed pipeline_opportunities
    const pipeCol = app.findCollectionByNameOrId('pipeline_opportunities')
    try {
      const existing = app.findRecordsByFilter('pipeline_opportunities', '', '', 1, 0)
      if (!existing || existing.length === 0) {
        const pipelineData = [
          {
            opportunity: 'Banco Arbi B2B',
            stage: 'Proposta apresentada, aguardando retorno',
            forecast_value: 23700,
            probability_pct: 70,
            weighted_value: 16590,
            forecast_date: '25/09/2026',
            estimated_hours: '100h/mês',
            order_index: 1,
          },
          {
            opportunity: 'Banco Arbi B2C',
            stage: 'Proposta apresentada, aguardando retorno',
            forecast_value: 17500,
            probability_pct: 70,
            weighted_value: 12250,
            forecast_date: '25/09/2026',
            estimated_hours: '100h/mês',
            order_index: 2,
          },
          {
            opportunity: 'AEROOH',
            stage: 'Proposta apresentada, aguardando retorno',
            forecast_value: 13900,
            probability_pct: 60,
            weighted_value: 8340,
            forecast_date: '25/09/2026',
            estimated_hours: '82h/mês',
            order_index: 3,
          },
          {
            opportunity: 'AIDU',
            stage: 'Proposta apresentada, aguardando retorno',
            forecast_value: 5800,
            probability_pct: 60,
            weighted_value: 3480,
            forecast_date: '25/09/2026',
            estimated_hours: '0h',
            order_index: 4,
          },
          {
            opportunity: 'Majô',
            stage: 'Aguardando agenda para apresentar proposta',
            forecast_value: 8600,
            probability_pct: 35,
            weighted_value: 3010,
            forecast_date: '15/10/2026',
            estimated_hours: '0h',
            order_index: 5,
          },
          {
            opportunity: 'GumYum',
            stage: 'Início de tratativas / Discovery',
            forecast_value: 35000,
            probability_pct: 20,
            weighted_value: 7000,
            forecast_date: '30/10/2026',
            estimated_hours: '0h',
            order_index: 6,
          },
        ]
        for (const item of pipelineData) {
          const r = new Record(pipeCol)
          for (const [k, v] of Object.entries(item)) {
            r.set(k, v)
          }
          app.save(r)
        }
      }
    } catch (_) {}
  },
  (app) => {
    // down migration
  },
)
