import {NextFunction, Request, Response, Router} from 'express'
import {Autenticacao, Perfil} from './services/autenticacao'
import {contextoAcesso} from './services/contexto-acesso'

export function exigeAdmin(metodo: string, caminho: string) {
  let p: string
  try {p = decodeURIComponent(caminho).replace(/\/+/g, '/').replace(/\/+$/, '').toLowerCase() || '/'}
  catch {return true}
  if (p === '/admin.html' || p === '/historico-admin' || /^\/admin(?:\/|$)/.test(p)) return true
  if (['GET', 'HEAD'].includes(metodo)) return false
  const rotasEquipe: [string, RegExp][] = [
    ['POST', /^\/solicitacoes-correcao$/],
    ['POST', /^\/manuais-corte(?:\/\d+\/duplicar)?$/],
    ['PUT', /^\/manuais-corte\/\d+$/],
    ['POST', /^\/(?:cortes|producao|itens-corte(?:\/lote)?|tecidos-defeitos(?:\/resolver-lote)?)$/],
    ['POST', /^\/cortes\/\d+\/(?:trabalhos|finalizar-itens)$/],
    ['POST', /^\/cortes\/\d+\/trabalhos\/\d+\/comecar-corte$/],
    ['PUT', /^\/cortes\/\d+\/trabalhos\/\d+\/horario$/],
    ['PUT', /^\/solicitacoes-correcao\/\d+\/visto$/],
    ['PUT', /^\/itens-corte\/\d+$/],
    ['DELETE', /^\/itens-corte\/\d+$/],
    ['POST', /^\/sankhya\/itens\/\d+\/replicar$/],
    ['PUT', /^\/sankhya\/itens\/\d+\/lancamento$/],
    ['PUT', /^\/tecidos-defeitos\/\d+\/situacao$/],
    ['DELETE', /^\/tecidos-defeitos\/\d+$/]
  ]
  return !rotasEquipe.some(([m, r]) => m === metodo && r.test(p))
}
export function podeAcessar(perfil: Perfil, metodo: string, caminho: string) {
  return perfil === 'admin' || !exigeAdmin(metodo, caminho)
}
export function origemValida(req: Request) {
  const origem = req.get('origin')
  return !!origem && origem === `${req.protocol}://${req.get('host')}` &&
    !['cross-site', 'same-site'].includes(req.get('sec-fetch-site') || '')
}
export function criarControleAcesso(auth: Autenticacao) {
  const router = Router()
  const nomeCookie = auth.ambiente === 'teste' ? 'corte_teste_sessao' : 'corte_sessao'
  const cookie = (req: Request) => {
    const parte = req.get('cookie')?.split(';').map(p => p.trim()).find(p => p.startsWith(nomeCookie + '='))
    return parte?.slice(nomeCookie.length + 1)
  }
  const opcoes = (req: Request) => ({httpOnly: true, secure: req.secure, sameSite: 'strict' as const, path: '/'})
  router.use((_req, res, next) => {res.setHeader('Cache-Control', 'no-store');next()})
  router.get('/primeiro-acesso', async (_req, res) => res.json({pendente: await auth.primeiroAcessoPendente()}))
  router.post('/primeiro-acesso', async (req, res) => {
    if (!origemValida(req)) return res.status(403).json({erro: 'Origem da solicitação inválida.'})
    if (process.env.NODE_ENV === 'production' && !req.secure) return res.status(400).json({erro: 'Use HTTPS para cadastrar a senha.'})
    const r = await auth.definirSenhaEquipe(req.body?.codigo, req.body?.senha, req.body?.confirmacao, req.ip || req.socket.remoteAddress || 'desconhecido')
    if (r.status === 429) {res.setHeader('Retry-After', '900');return res.status(429).json({erro: 'Muitas tentativas. Aguarde 15 minutos.'})}
    if (r.status === 401) return res.status(401).json({erro: 'Código de ativação inválido ou indisponível.'})
    if (r.status === 409) return res.status(409).json({erro: 'A equipe já possui uma senha. Volte para entrar.'})
    if (r.status === 400) return res.status(400).json({erro: 'Use uma senha de 6 a 200 caracteres, diferente do código, e repita a mesma senha.'})
    return res.json({ok: true})
  })
  router.get('/sessao', async (req, res) => {
    const conta = await auth.consultar(cookie(req))
    if (!conta) return res.status(401).json({erro: 'Entre para continuar.'})
    return res.json({...conta, ambiente: auth.ambiente})
  })
  router.post('/entrar', async (req, res) => {
    if (!origemValida(req)) return res.status(403).json({erro: 'Origem da solicitação inválida.'})
    if (process.env.NODE_ENV === 'production' && !req.secure) return res.status(400).json({erro: 'Use HTTPS para entrar.'})
    const r = await auth.autenticar(req.body?.login, req.body?.senha, req.ip || req.socket.remoteAddress || 'desconhecido')
    if (r.status === 429) {res.setHeader('Retry-After', '900');return res.status(429).json({erro: 'Muitas tentativas. Aguarde 15 minutos antes de tentar novamente.'})}
    if (r.status !== 200) return res.status(401).json({erro: 'Usuário ou senha incorretos.'})
    await auth.sair(cookie(req))
    res.cookie(nomeCookie, r.token, {...opcoes(req), maxAge: 12 * 60 * 60 * 1000})
    return res.json({...r.conta, ambiente: auth.ambiente})
  })
  router.post('/sair', async (req, res) => {
    if (!origemValida(req)) return res.status(403).json({erro: 'Origem da solicitação inválida.'})
    await auth.sair(cookie(req));res.clearCookie(nomeCookie, opcoes(req));res.json({ok: true})
  })
  const proteger = async (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store')
    const conta = await auth.consultar(cookie(req))
    const pagina = req.path === '/' || req.path.endsWith('.html')
    if (!conta) {
      if (pagina && ['GET', 'HEAD'].includes(req.method)) return res.redirect('/login.html')
      return res.status(401).json({erro: 'Sua sessão terminou. Entre novamente.', codigo: 'SESSAO_EXPIRADA'})
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !origemValida(req)) return res.status(403).json({erro: 'Origem da solicitação inválida.'})
    if (!podeAcessar(conta.perfil, req.method, req.path)) {
      if (pagina) return res.redirect('/index.html')
      return res.status(403).json({erro: 'Esta ação está disponível somente para o administrador.'})
    }
    res.locals.acesso = conta
    return contextoAcesso.run(conta, next)
  }
  return {router, proteger}
}
