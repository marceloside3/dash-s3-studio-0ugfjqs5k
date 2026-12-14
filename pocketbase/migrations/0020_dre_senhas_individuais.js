// Redefine as senhas individuais dos 3 usuários do DRE (porta de entrada única
// do painel: login individual, a senha geral compartilhada sai de cena).
//
// Mesmo algoritmo do hook dre_gerencial.js: SHA-256(senha + SALT) em texto puro
// na coleção dre_usuarios ($security.validatePassword não existe no JSVM).
//
// Idempotente: só grava quando o hash armazenado difere do alvo; em base vazia
// cria os usuários seed (no-op se já existem).
migrate(
  (app) => {
    const SALT = 'side3-dre-gerencial-v1'
    const hashSenha = (senha) => $security.sha256(senha + SALT)

    const seeds = [
      { nome: 'Lucas', email: 'lucas@side3.com', papel: 'admin', senha: 'S3@Lucas2026' },
      { nome: 'Vitor', email: 'vitor@side3.com', papel: 'socio', senha: 'S3@Vitor2026' },
      { nome: 'Mari', email: 'mari@side3.com', papel: 'financeiro', senha: 'S3@Mari2026' },
    ]

    const col = app.findCollectionByNameOrId('dre_usuarios')

    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i]
      const alvo = hashSenha(s.senha)

      let rec
      try {
        rec = app.findFirstRecordByFilter('dre_usuarios', 'email = {:e}', { e: s.email })
      } catch (_) {
        // Não existe ainda — cria (base nova/cópia vazia).
        rec = new Record(col)
        rec.set('nome', s.nome)
        rec.set('email', s.email)
        rec.set('papel', s.papel)
        rec.set('ativo', true)
        rec.set('senha_hash', alvo)
        app.save(rec)
        console.log('0020: criado usuário DRE ' + s.email)
        continue
      }

      if (rec.getString('senha_hash') !== alvo) {
        rec.set('senha_hash', alvo)
        app.save(rec)
        console.log('0020: senha redefinida para ' + s.email)
      }
    }
  },
  (app) => {
    // down: nada a reverter (senhas anteriores eram desconhecidas).
  },
)
