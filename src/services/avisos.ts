import db from '../database-pg'
import {obterLembretesExpediente} from './lembrete-expediente'
import {createHash} from 'crypto'
import {ErroRegra} from './corte-bloqueado'
import {contextoAcesso} from './contexto-acesso'
import {numeroCorteValido} from '../utils/validacoes'

export const tituloInicialAvisos = 'Bommmm diaaaaaaa! Bora trabalhar????? porque a vida não é um morango e NÃO SE ESQUEÇA DO LANÇAMENTOOOO! O T.I ANDYZINHO LINDEZO AGRADECE S2❣️'
const descricaoInicial = 'Assuma sua mesa para registrar o início do turno e bora pra luta!!'
function texto(v: unknown, nome: string, min: number, max: number) {
  if(typeof v!=='string'||v.trim().length<min||v.trim().length>max)throw new ErroRegra(400,`Informe ${nome} (${min} a ${max} caracteres).`)
  return v.trim()
}
function admin() {
  const a=contextoAcesso.getStore()
  if(a?.perfil!=='admin')throw new ErroRegra(403,'Somente o administrador pode gerenciar avisos.')
  return a.login
}
export function validarConfiguracaoAvisos(d: any) {
  if(!d||typeof d.ativo!=='boolean'||typeof d.som!=='boolean'||typeof d.dias_uteis!=='boolean'||!Number.isInteger(d.versao)||d.versao<0)throw new ErroRegra(400,'Atualize a configuração e confira as opções do aviso.')
  if(!Array.isArray(d.horarios)||d.horarios.length>10||d.horarios.some((h:unknown)=>typeof h!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(h)))throw new ErroRegra(400,'Informe até 10 horários válidos, como 06:00 e 07:30.')
  const horarios=[...new Set<string>(d.horarios)].sort()
  if(horarios.length!==d.horarios.length||(d.ativo&&!horarios.length))throw new ErroRegra(400,'Informe pelo menos um horário para ativar e não repita horários.')
  return {ativo:d.ativo,som:d.som,dias_uteis:d.dias_uteis,versao:d.versao,horarios,titulo:texto(d.titulo,'a frase do aviso',3,5000),descricao:texto(d.descricao??'','o complemento',0,5000)}
}
export function validarAvisoAvulso(d: any) {
  if(typeof d?.chave_envio!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(d.chave_envio))throw new ErroRegra(400,'Reabra o formulário e tente novamente.')
  if(![15,30,60,120].includes(d.duracao))throw new ErroRegra(400,'Escolha por quanto tempo o aviso ficará disponível.')
  let agendamento: string|null=null
  if(d.agendamento!==undefined&&d.agendamento!==null&&d.agendamento!==''){
    agendamento=texto(d.agendamento,'a data e hora do agendamento',16,16)
    if(!/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(agendamento)||!Number.isFinite(Date.parse(agendamento+':00Z'))||new Date(agendamento+':00Z').toISOString().slice(0,16)!==agendamento)throw new ErroRegra(400,'Informe uma data e hora válidas para o aviso.')
  }
  return {chave_envio:d.chave_envio.toLowerCase(),titulo:texto(d.titulo,'o título',3,250),mensagem:texto(d.mensagem,'a mensagem',3,5000),duracao:d.duracao as number,agendamento}
}
export async function prepararAvisos() {
  const c=await db.connect()
  try{
    await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(1129271892,107)')
    await c.query(`CREATE TABLE IF NOT EXISTS avisos_config (
      id INTEGER PRIMARY KEY CHECK(id=1),ativo BOOLEAN NOT NULL DEFAULT TRUE,
      titulo VARCHAR(5000) NOT NULL,descricao VARCHAR(5000) NOT NULL DEFAULT '',
      horarios TEXT[] NOT NULL DEFAULT ARRAY['06:00','07:30'],dias_uteis BOOLEAN NOT NULL DEFAULT TRUE,
      som BOOLEAN NOT NULL DEFAULT TRUE,versao INTEGER NOT NULL DEFAULT 0,
      atualizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),atualizado_por TEXT)`)
    await c.query(`INSERT INTO avisos_config(id,titulo,descricao) VALUES(1,$1,$2) ON CONFLICT DO NOTHING`,[tituloInicialAvisos,descricaoInicial])
    await c.query(`CREATE TABLE IF NOT EXISTS avisos_avulsos (
      id BIGSERIAL PRIMARY KEY,chave_envio UUID NOT NULL UNIQUE,assinatura TEXT NOT NULL,
      titulo VARCHAR(250) NOT NULL,mensagem VARCHAR(5000) NOT NULL,
      inicio_em TIMESTAMPTZ NOT NULL,fim_em TIMESTAMPTZ NOT NULL,
      criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),criado_por TEXT NOT NULL,
      cancelado_em TIMESTAMPTZ,cancelado_por TEXT)`)
    await c.query('ALTER TABLE avisos_config ALTER COLUMN titulo TYPE VARCHAR(5000), ALTER COLUMN descricao TYPE VARCHAR(5000)')
    await c.query('ALTER TABLE avisos_avulsos ALTER COLUMN mensagem TYPE VARCHAR(5000)')
    await c.query('CREATE INDEX IF NOT EXISTS avisos_avulsos_ativos_idx ON avisos_avulsos(inicio_em,fim_em) WHERE cancelado_em IS NULL')
    await c.query('ALTER TABLE avisos_config ENABLE ROW LEVEL SECURITY');await c.query('ALTER TABLE avisos_avulsos ENABLE ROW LEVEL SECURITY')
    await c.query('COMMIT')
  }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
}
// O banco calcula o horário de Brasília, inclusive janelas que passam da meia-noite.
export async function obterAvisos() {
  const r=await db.query(`WITH cfg AS (SELECT * FROM avisos_config WHERE id=1),
    recorrentes AS (
      SELECT 'turno:'||c.versao||':'||TO_CHAR(d.dia,'YYYY-MM-DD')||':'||h.hora AS id,
        c.titulo,c.descricao AS mensagem,'turno'::text AS tipo,h.hora AS horario,c.som,
        (d.dia::date+h.hora::time) AT TIME ZONE 'America/Sao_Paulo' AS inicio_em,
        ((d.dia::date+h.hora::time) AT TIME ZONE 'America/Sao_Paulo')+INTERVAL '1 hour' AS fim_em
      FROM cfg c CROSS JOIN LATERAL UNNEST(c.horarios) h(hora)
      CROSS JOIN LATERAL GENERATE_SERIES((NOW() AT TIME ZONE 'America/Sao_Paulo')::date-1,
        (NOW() AT TIME ZONE 'America/Sao_Paulo')::date,INTERVAL '1 day') d(dia)
      WHERE c.ativo AND (NOT c.dias_uteis OR EXTRACT(ISODOW FROM d.dia) BETWEEN 1 AND 5)
    ), ativos AS (
      SELECT * FROM recorrentes WHERE inicio_em<=NOW() AND fim_em>NOW()
      UNION ALL SELECT 'avulso:'||a.id,a.titulo,a.mensagem,'avulso'::text,NULL::text,c.som,a.inicio_em,a.fim_em
      FROM avisos_avulsos a CROSS JOIN cfg c WHERE a.cancelado_em IS NULL AND a.inicio_em<=NOW() AND a.fim_em>NOW()
    ) SELECT NOW() AS agora,(SELECT ROW_TO_JSON(c) FROM cfg c) AS configuracao,
      COALESCE((SELECT JSON_AGG(a ORDER BY (a.tipo='avulso') DESC,a.inicio_em DESC,a.id) FROM ativos a),'[]'::json) AS ativos`)
  const resposta=r.rows[0]
  const expediente=await obterLembretesExpediente(new Date(resposta.agora),resposta.configuracao?.som===true)
  resposta.ativos=[...resposta.ativos,...expediente]
  return resposta
}
export async function configurarAvisos(dados: any) {
  const login=admin(),d=validarConfiguracaoAvisos(dados)
  const r=await db.query(`UPDATE avisos_config SET ativo=$1,titulo=$2,descricao=$3,horarios=$4,dias_uteis=$5,som=$6,versao=versao+1,atualizado_em=NOW(),atualizado_por=$7
    WHERE id=1 AND versao=$8 RETURNING *`,[d.ativo,d.titulo,d.descricao,d.horarios,d.dias_uteis,d.som,login,d.versao])
  if(!r.rows.length)throw new ErroRegra(409,'Os avisos foram alterados em outra tela. Recarregue a configuração antes de salvar.')
  return r.rows[0]
}
export async function enviarAviso(dados: any) {
  const login=admin(),d=validarAvisoAvulso(dados)
  const assinatura=createHash('sha256').update(JSON.stringify([d.titulo,d.mensagem,d.duracao,d.agendamento,login])).digest('hex')
  const existente=(await db.query('SELECT * FROM avisos_avulsos WHERE chave_envio=$1',[d.chave_envio])).rows[0]
  if(existente){if(existente.assinatura!==assinatura)throw new ErroRegra(409,'Este envio já foi usado. Altere a mensagem e tente novamente.');return existente}
  const r=await db.query(`WITH momento AS (SELECT COALESCE($5::timestamp AT TIME ZONE 'America/Sao_Paulo',NOW()) AS inicio)
    INSERT INTO avisos_avulsos(chave_envio,assinatura,titulo,mensagem,inicio_em,fim_em,criado_por)
    SELECT $1,$2,$3,$4,inicio,inicio+($6::integer*INTERVAL '1 minute'),$7 FROM momento
    WHERE $5::text IS NULL OR inicio>NOW()
    ON CONFLICT(chave_envio) DO NOTHING RETURNING *`,[d.chave_envio,assinatura,d.titulo,d.mensagem,d.agendamento,d.duracao,login])
  if(r.rows.length)return r.rows[0]
  const concorrente=(await db.query('SELECT * FROM avisos_avulsos WHERE chave_envio=$1',[d.chave_envio])).rows[0]
  if(concorrente){if(concorrente.assinatura!==assinatura)throw new ErroRegra(409,'Este envio já foi usado para outro aviso.');return concorrente}
  throw new ErroRegra(400,'Escolha um horário futuro para agendar ou selecione Enviar agora.')
}
export async function listarAvisosAdmin() {
  admin()
  const [config,avisos]=await Promise.all([
    db.query('SELECT * FROM avisos_config WHERE id=1'),
    db.query(`SELECT id,titulo,mensagem,inicio_em,fim_em,criado_em,criado_por,
      CASE WHEN cancelado_em IS NOT NULL THEN 'CANCELADO' WHEN fim_em<=NOW() THEN 'ENCERRADO' WHEN inicio_em>NOW() THEN 'AGENDADO' ELSE 'ATIVO' END AS status
      FROM avisos_avulsos ORDER BY id DESC LIMIT 20`)
  ])
  return {configuracao:config.rows[0],avisos:avisos.rows}
}
export async function cancelarAviso(id: unknown) {
  const login=admin()
  if(!numeroCorteValido(id))throw new ErroRegra(400,'Aviso inválido.')
  const r=await db.query('UPDATE avisos_avulsos SET cancelado_em=COALESCE(cancelado_em,NOW()),cancelado_por=COALESCE(cancelado_por,$2) WHERE id=$1 RETURNING id',[id,login])
  if(!r.rows.length)throw new ErroRegra(404,'Aviso não encontrado.')
  return {ok:true}
}
