import db from '../database-pg'
import {ErroRegra} from './corte-bloqueado'
import {numeroCorteValido} from '../utils/validacoes'
import {contextoAcesso} from './contexto-acesso'

function texto(valor: unknown, nome: string, minimo: number, maximo: number) {
  if (typeof valor !== 'string' || valor.trim().length < minimo || valor.trim().length > maximo) throw new ErroRegra(400, `Informe ${nome} (${minimo} a ${maximo} caracteres).`)
  return valor.trim()
}
function conta() {
  const acesso = contextoAcesso.getStore()
  if (!acesso) throw new ErroRegra(401, 'Entre para continuar.')
  return acesso
}
export async function prepararSolicitacoesCorrecao() {
  await db.query(`CREATE TABLE IF NOT EXISTS solicitacoes_correcao (
    id BIGSERIAL PRIMARY KEY, chave_envio UUID NOT NULL UNIQUE,
    numero_corte INTEGER NOT NULL, produto TEXT NOT NULL,
    solicitante VARCHAR(100) NOT NULL, descricao VARCHAR(1000) NOT NULL,
    acesso_login TEXT NOT NULL, criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status TEXT NOT NULL DEFAULT 'PENDENTE' CHECK(status IN('PENDENTE','ATENDIDA')),
    retorno VARCHAR(1000), atendido_em TIMESTAMPTZ, atendido_por TEXT,
    versao INTEGER NOT NULL DEFAULT 0)`)
  await db.query('ALTER TABLE solicitacoes_correcao ADD COLUMN IF NOT EXISTS visto_em TIMESTAMPTZ')
  await db.query("CREATE INDEX IF NOT EXISTS solicitacoes_correcao_nao_vistas_idx ON solicitacoes_correcao(id DESC) WHERE status='ATENDIDA' AND visto_em IS NULL")
  // Sem FK: o pedido e a resposta permanecem mesmo se o corte for excluído.
  await db.query('CREATE INDEX IF NOT EXISTS solicitacoes_correcao_fila_idx ON solicitacoes_correcao(status,id DESC)')
  await db.query('CREATE INDEX IF NOT EXISTS solicitacoes_correcao_corte_idx ON solicitacoes_correcao(numero_corte,id DESC)')
  await db.query('ALTER TABLE solicitacoes_correcao ENABLE ROW LEVEL SECURITY')
}
export async function criarSolicitacao(dados: any) {
  const acesso = conta()
  if (!numeroCorteValido(dados?.numero_corte)) throw new ErroRegra(400, 'Informe um número de corte válido.')
  if (typeof dados?.chave_envio !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(dados.chave_envio)) throw new ErroRegra(400, 'Reabra o pedido e tente novamente.')
  const nome = texto(dados.solicitante, 'quem está solicitando', 2, 100)
  const descricao = texto(dados.descricao, 'o que precisa ser corrigido', 5, 1000)
  const valores = [dados.chave_envio, Number(dados.numero_corte), nome, descricao, acesso.login]
  const r = await db.query(`INSERT INTO solicitacoes_correcao(chave_envio,numero_corte,produto,solicitante,descricao,acesso_login)
    SELECT $1,$2,produto,$3,$4,$5 FROM cortes WHERE numero=$2
    ON CONFLICT(chave_envio) DO NOTHING RETURNING *`, valores)
  if (r.rows.length) return r.rows[0]
  const anterior = (await db.query('SELECT * FROM solicitacoes_correcao WHERE chave_envio=$1', [dados.chave_envio])).rows[0]
  if (!anterior) throw new ErroRegra(404, 'Corte não encontrado. Atualize a tela.')
  if (anterior.numero_corte !== Number(dados.numero_corte) || anterior.solicitante !== nome || anterior.descricao !== descricao || anterior.acesso_login !== acesso.login) throw new ErroRegra(409, 'Este envio já foi usado para outro pedido. Reabra a solicitação.')
  return anterior
}
export async function listarSolicitacoes(query: any, admin: boolean) {
  const acesso = conta()
  if (admin && acesso.perfil !== 'admin') throw new ErroRegra(403, 'Acesso restrito ao administrador.')
  const numero = query.numero === undefined || query.numero === '' ? null : query.numero
  if ((!admin && numero === null) || (numero !== null && !numeroCorteValido(numero))) throw new ErroRegra(400, 'Informe um número de corte válido.')
  const status = admin ? query.status || 'PENDENTE' : 'TODAS'
  if (!['PENDENTE','ATENDIDA','TODAS'].includes(status)) throw new ErroRegra(400, 'Filtro de pedidos inválido.')
  const r = await db.query(`SELECT * FROM solicitacoes_correcao
    WHERE ($1::integer IS NULL OR numero_corte=$1) AND ($2::text='TODAS' OR status=$2)
    ORDER BY id DESC LIMIT 101`, [numero, status])
  const pendentes = admin ? Number((await db.query("SELECT COUNT(*)::integer AS total FROM solicitacoes_correcao WHERE status='PENDENTE'")).rows[0].total) : undefined
  return {pedidos: r.rows.slice(0,100), tem_mais: r.rows.length > 100, ...(admin ? {pendentes} : {})}
}
export async function atenderSolicitacao(id: unknown, dados: any) {
  const acesso = conta()
  if (acesso.perfil !== 'admin') throw new ErroRegra(403, 'Acesso restrito ao administrador.')
  if (!numeroCorteValido(id) || !Number.isInteger(dados?.versao) || dados.versao < 0) throw new ErroRegra(400, 'Atualize o pedido antes de concluir.')
  const retorno = texto(dados.retorno, 'o que foi feito ou por que não foi necessário corrigir', 3, 1000)
  const r = await db.query(`UPDATE solicitacoes_correcao SET status='ATENDIDA',retorno=$1,atendido_em=NOW(),atendido_por=$2,visto_em=NULL,versao=versao+1
    WHERE id=$3 AND status='PENDENTE' AND versao=$4 RETURNING *`, [retorno, acesso.login, id, dados.versao])
  if (!r.rows.length) throw new ErroRegra(409, 'Este pedido já foi atendido ou mudou. Atualize a lista.')
  return r.rows[0]
}

export async function resumoCorrecoes(){
  conta()
  const r=await db.query(`SELECT COUNT(*) FILTER(WHERE status='PENDENTE')::integer AS pendentes,
    COUNT(*) FILTER(WHERE status='ATENDIDA' AND visto_em IS NULL)::integer AS nao_vistas FROM solicitacoes_correcao`)
  return r.rows[0]
}

export async function caixaCorrecoes(query:any){
  conta()
  const filtro=query.filtro??'novas',antes=query.antes===undefined?null:query.antes
  if(!['novas','pendentes','historico'].includes(filtro)||(antes!==null&&!numeroCorteValido(antes)))throw new ErroRegra(400,'Filtro de correções inválido.')
  const r=await db.query(`SELECT * FROM solicitacoes_correcao
    WHERE ($1::text='historico' OR ($1='novas' AND status='ATENDIDA' AND visto_em IS NULL) OR ($1='pendentes' AND status='PENDENTE'))
    AND ($2::bigint IS NULL OR id<$2) ORDER BY id DESC LIMIT 21`,[filtro,antes])
  const pedidos=r.rows.slice(0,20)
  return {pedidos,proximo_cursor:r.rows.length>20?pedidos[pedidos.length-1].id:null}
}

export async function marcarRespostaVista(id:unknown,dados:any){
  conta()
  if(!numeroCorteValido(id)||!Number.isInteger(dados?.versao)||dados.versao<0)throw new ErroRegra(400,'Atualize a resposta antes de marcar como vista.')
  const r=await db.query(`UPDATE solicitacoes_correcao SET visto_em=COALESCE(visto_em,NOW())
    WHERE id=$1 AND status='ATENDIDA' AND versao=$2 RETURNING *`,[id,dados.versao])
  if(!r.rows.length)throw new ErroRegra(409,'Esta resposta não está disponível ou mudou. Atualize a lista.')
  return r.rows[0]
}
