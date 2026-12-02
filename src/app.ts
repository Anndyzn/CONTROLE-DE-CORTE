import express from "express"
import path from "path"
import {readFile} from 'fs/promises'
import {Autenticacao} from './services/autenticacao'
import {criarControleAcesso} from './http-acesso'

import cortesRoutes from "./routes/cortes.routes"
import producaoRoutes from "./routes/producao.routes"
import itensRoutes from "./routes/itens.routes"
import consultasRoutes from "./routes/consultas.routes"
import historicoAdminRoutes from "./routes/historico-admin.routes"
import sankhyaRoutes from "./routes/sankhya.routes"
import nomenclaturasRoutes from "./routes/nomenclaturas.routes"
import sankhyaNomesRoutes from "./routes/sankhya-nomes.routes"
import lancamentosSankhyaRoutes from "./routes/sankhya-lancamentos.routes"
import acompanhamentoSankhyaRoutes from "./routes/sankhya-acompanhamento.routes"
import trabalhosRoutes from "./routes/trabalhos.routes"
import tecidosDefeitosRoutes from "./routes/tecidos-defeitos.routes"
import manuaisCorteRoutes from './routes/manuais-corte.routes'
import solicitacoesCorrecaoRoutes from './routes/solicitacoes-correcao.routes'
import avisosRoutes from './routes/avisos.routes'

export function criarAplicacao(auth: Autenticacao) {
const app = express()
app.set('trust proxy', 1)
app.disable('x-powered-by')
const ambiente = auth.ambiente
const acesso = criarControleAcesso(auth)
const publico = path.join(__dirname, 'public')
for (const pasta of ['css', 'js', 'img']) app.use('/' + pasta, express.static(path.join(publico, pasta)))
app.get('/favicon.png', (_req, res) => res.sendFile(path.join(publico, 'favicon.png')))
app.get('/login.html', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.sendFile(path.join(publico, 'login.html'))
})
app.use('/auth', express.json({limit: '2kb'}), acesso.router)
app.use(acesso.proteger)
const paginas = new Set(['index.html','consultar.html','admin.html','sankhya.html','tecidos.html','manuais.html'])
app.use(async (req, res, next) => {
  const nome = req.path === '/' ? 'index.html' : req.path.slice(1)
  if (!['GET', 'HEAD'].includes(req.method) || !paginas.has(nome)) return next()
  const html = await readFile(path.join(publico, nome), 'utf8')
  res.type('html').send(html.replace('<html lang="pt-BR">', `<html lang="pt-BR" data-perfil="${res.locals.acesso.perfil}" data-login="${res.locals.acesso.login}" data-ambiente="${ambiente}">`)
    .replace('<head>', '<head><link rel="stylesheet" href="/css/components/acesso.css"><script type="module" src="/js/core/acesso.js"></script><script type="module" src="/js/core/solicitacoes-correcao.js"></script>'))
})

app.use('/manuais-corte', manuaisCorteRoutes)
app.use(express.json())

app.use(cortesRoutes)
app.use(producaoRoutes)
app.use(itensRoutes)
app.use(consultasRoutes)
app.use(historicoAdminRoutes)
app.use(sankhyaRoutes)
app.use(sankhyaNomesRoutes)
app.use(lancamentosSankhyaRoutes)
app.use(acompanhamentoSankhyaRoutes)
app.use(nomenclaturasRoutes)
app.use(trabalhosRoutes)
app.use(tecidosDefeitosRoutes)
app.use(solicitacoesCorrecaoRoutes)
app.use(avisosRoutes)
app.use((_req, res) => {res.status(404).json({erro: 'Endereço não encontrado.'})})
app.use((erro: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (res.headersSent) return res.end()
  if (erro?.type === 'entity.parse.failed') return res.status(400).json({erro: 'Dados inválidos.'})
  if (erro?.type === 'entity.too.large') return res.status(413).json({erro: 'O envio excedeu o limite permitido.'})
  console.error('Falha ao atender solicitação:', erro?.code || 'erro interno')
  return res.status(500).json({erro: 'Não foi possível atender a solicitação. Tente novamente.'})
})

return app
}
