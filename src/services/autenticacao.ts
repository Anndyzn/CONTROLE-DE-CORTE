import {createHash, randomBytes} from 'crypto'
import {readFileSync} from 'fs'
import path from 'path'
import {Pool} from 'pg'
import {hashValido, conferirSenha, criarHashSenha} from './senhas'

export type Perfil = 'admin' | 'equipe'
export type Acesso = {login: string; perfil: Perfil; nome: string}
export type Credenciais = {admin: string; teste: string; equipe: string | {ativacao: string}}
export const resumirToken = (token: string) => createHash('sha256').update(token).digest('hex')

export function carregarCredenciais(env: NodeJS.ProcessEnv = process.env): Credenciais {
  let dados: any
  try { dados = JSON.parse(env.AUTH_CREDENTIALS || readFileSync(path.resolve(env.AUTH_CREDENTIALS_FILE || '.auth.local.json'), 'utf8')) }
  catch { throw new Error('Configure os acessos com npm run auth:setup antes de iniciar. No Render, configure AUTH_CREDENTIALS com o JSON de hashes.') }
  if (!dados || !hashValido(dados.admin) || !hashValido(dados.teste) || !(hashValido(dados.equipe) || hashValido(dados.equipe?.ativacao))) throw new Error('Configuração dos acessos inválida; execute npm run auth:setup.')
  return {admin: dados.admin, equipe: dados.equipe, teste: dados.teste}
}

export function criarAutenticacao(db: Pool, credenciais: Credenciais, ambiente: 'teste' | 'producao') {
  const assinatura = resumirToken(JSON.stringify(credenciais))
  const ativacao = typeof credenciais.equipe === 'object' ? credenciais.equipe.ativacao : null
  const configuracaoEquipe = ativacao ? resumirToken(ativacao) : null
  async function preparar() {
    await db.query(`CREATE TABLE IF NOT EXISTS acesso_sessoes (
      token_hash TEXT PRIMARY KEY, login TEXT NOT NULL, ambiente TEXT NOT NULL,
      assinatura TEXT NOT NULL, expira_em TIMESTAMPTZ NOT NULL)`)
    await db.query(`CREATE TABLE IF NOT EXISTS acesso_tentativas (
      chave TEXT PRIMARY KEY, quantidade INTEGER NOT NULL, ate TIMESTAMPTZ NOT NULL)`)
    await db.query(`CREATE TABLE IF NOT EXISTS acesso_equipe (
      ambiente TEXT NOT NULL, configuracao TEXT NOT NULL, senha_hash TEXT,
      ativado_em TIMESTAMPTZ, PRIMARY KEY(ambiente,configuracao))`)
    await db.query('ALTER TABLE acesso_equipe ENABLE ROW LEVEL SECURITY')
    if (ativacao && ambiente === 'producao') await db.query(`INSERT INTO acesso_equipe(ambiente,configuracao) VALUES($1,$2) ON CONFLICT DO NOTHING`, [ambiente, configuracaoEquipe])
    await db.query('ALTER TABLE acesso_sessoes ENABLE ROW LEVEL SECURITY')
    await db.query('ALTER TABLE acesso_tentativas ENABLE ROW LEVEL SECURITY')
    await db.query('CREATE INDEX IF NOT EXISTS acesso_sessoes_expira_idx ON acesso_sessoes(expira_em)')
    await db.query('CREATE INDEX IF NOT EXISTS acesso_tentativas_ate_idx ON acesso_tentativas(ate)')
    await db.query('DELETE FROM acesso_sessoes WHERE expira_em <= NOW()')
    await db.query('DELETE FROM acesso_tentativas WHERE ate <= NOW()')
  }
  async function hashEquipe() {
    if (!ativacao) return credenciais.equipe as string
    const r = await db.query('SELECT senha_hash FROM acesso_equipe WHERE ambiente=$1 AND configuracao=$2', [ambiente, configuracaoEquipe])
    return r.rows[0]?.senha_hash as string | undefined
  }
  async function primeiroAcessoPendente() {
    return ambiente === 'producao' && !!ativacao && !(await hashEquipe())
  }
  async function limitar(ip: string, nome: string) {
    const chaves = [`${ambiente}:ip:${ip}`, `${ambiente}:conta:${ip}:${nome}`].map(resumirToken)
    async function contar(chave: string) {
      const r = await db.query(`INSERT INTO acesso_tentativas(chave,quantidade,ate)
        VALUES($1,1,NOW()+INTERVAL '15 minutes')
        ON CONFLICT(chave) DO UPDATE SET quantidade=CASE WHEN acesso_tentativas.ate<=NOW() THEN 1 ELSE acesso_tentativas.quantidade+1 END,
        ate=CASE WHEN acesso_tentativas.ate<=NOW() THEN NOW()+INTERVAL '15 minutes' ELSE acesso_tentativas.ate END RETURNING quantidade`, [chave])
      return Number(r.rows[0].quantidade)
    }
    return {bloqueado: await contar(chaves[0]) > 30 || await contar(chaves[1]) > 5, chave: chaves[1]}
  }
  async function definirSenhaEquipe(codigo: unknown, senha: unknown, confirmacao: unknown, ip: string) {
    if ((await limitar(ip, 'ativacao-equipe')).bloqueado) return {status: 429 as const}
    if (ambiente !== 'producao' || !ativacao || !await conferirSenha(codigo, ativacao)) return {status: 401 as const}
    if (!await primeiroAcessoPendente()) return {status: 409 as const}
    if (typeof senha !== 'string' || senha !== confirmacao || senha.trim().length < 6 || senha.length > 200) return {status: 400 as const}
    // O código é descartável e não pode ser reutilizado como a senha permanente.
    if (await conferirSenha(senha, ativacao)) return {status: 400 as const}
    const hash = await criarHashSenha(senha)
    const r = await db.query(`UPDATE acesso_equipe SET senha_hash=$1,ativado_em=NOW()
      WHERE ambiente=$2 AND configuracao=$3 AND senha_hash IS NULL RETURNING ambiente`, [hash, ambiente, configuracaoEquipe])
    return {status: r.rows.length ? 200 as const : 409 as const}
  }
  function acesso(login: string): Acesso | null {
    if (login === 'admin') return {login, perfil: 'admin', nome: 'Administrador'}
    if (ambiente === 'producao' && login === 'equipe') return {login, perfil: 'equipe', nome: 'Equipe'}
    if (ambiente === 'teste' && login === 'teste') return {login, perfil: 'equipe', nome: 'Teste'}
    return null
  }
  async function autenticar(login: unknown, senha: unknown, ip: string) {
    const nome = typeof login === 'string' ? login.trim().toLowerCase().slice(0, 100) : ''
    // O bloqueio é compartilhado entre processos e persiste nos reinícios.
    const limite = await limitar(ip, nome)
    if (limite.bloqueado) return {status: 429 as const}
    const conta = acesso(nome)
    // Mesmo custo para usuário inexistente ou de outro ambiente.
    const hash = conta && nome === 'equipe' ? await hashEquipe() : conta && nome === 'teste' ? credenciais.teste : credenciais.admin
    const confere = await conferirSenha(senha, hash || credenciais.admin)
    if (!conta || !hash || !confere) return {status: 401 as const}
    await db.query('DELETE FROM acesso_tentativas WHERE chave=$1', [limite.chave])
    const token = randomBytes(32).toString('hex')
    await db.query(`INSERT INTO acesso_sessoes(token_hash,login,ambiente,assinatura,expira_em)
      VALUES($1,$2,$3,$4,NOW()+INTERVAL '12 hours')`, [resumirToken(token), nome, ambiente, assinatura])
    return {status: 200 as const, token, conta}
  }
  async function consultar(token: string | undefined) {
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return null
    const r = await db.query(`SELECT login FROM acesso_sessoes WHERE token_hash=$1 AND ambiente=$2 AND assinatura=$3 AND expira_em>NOW()`, [resumirToken(token), ambiente, assinatura])
    return r.rows.length ? acesso(r.rows[0].login) : null
  }
  async function sair(token: string | undefined) {
    if (token) await db.query('DELETE FROM acesso_sessoes WHERE token_hash=$1', [resumirToken(token)])
  }
  return {preparar, autenticar, consultar, sair, ambiente, primeiroAcessoPendente, definirSenhaEquipe}
}
export type Autenticacao = ReturnType<typeof criarAutenticacao>
