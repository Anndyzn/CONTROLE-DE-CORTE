import db from './database-pg'
import {configurarAmbiente} from './ambiente'
import {carregarCredenciais, criarAutenticacao} from './services/autenticacao'
import { prepararHistoricoAdmin } from "./services/historico-admin"
import { prepararCorrespondenciasSankhya } from "./services/sankhya-preparacao"
import { prepararNomesSankhya } from "./services/sankhya-nomes"
import { prepararLancamentosSankhya } from "./routes/sankhya-lancamentos.routes"
import { prepararAcompanhamentoSankhya } from "./routes/sankhya-acompanhamento.routes"
import { prepararTrabalhosCorte } from "./services/trabalho-corte"
import { prepararTecidosDefeitos } from "./services/tecidos-defeitos"
import { prepararManuaisCorte } from './services/manuais-corte'
import {criarAplicacao} from './app'
import {prepararSolicitacoesCorrecao} from './services/solicitacoes-correcao'
import {prepararAvisos} from './services/avisos'
const ambiente = configurarAmbiente().ambiente
const auth = criarAutenticacao(db, carregarCredenciais(), ambiente)
const app = criarAplicacao(auth)
const PORT =
  process.env.PORT || 3000

auth.preparar().then(prepararHistoricoAdmin).then(prepararCorrespondenciasSankhya).then(prepararNomesSankhya).then(prepararLancamentosSankhya).then(prepararAcompanhamentoSankhya).then(prepararTrabalhosCorte).then(prepararTecidosDefeitos).then(prepararManuaisCorte).then(prepararSolicitacoesCorrecao).then(prepararAvisos).then(() => {
  app.listen(PORT, (erro?: Error) => {
    if (erro) { console.error('Não foi possível abrir a porta do servidor.'); process.exit(1) }
    console.log(`Servidor rodando na porta ${PORT}`)
  })
}).catch(erro => {
  console.error("Não foi possível preparar as estruturas do sistema:", erro)
  process.exit(1)
})
