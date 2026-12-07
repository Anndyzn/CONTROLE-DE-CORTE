import db from "../database-pg"
import { ErroRegra } from "./corte-bloqueado"
import { PoolClient } from 'pg'

const limiteFoto = 2 * 1024 * 1024
const posicoesFotos = (prefixo: string) => `ARRAY_REMOVE(ARRAY[CASE WHEN ${prefixo} IS NOT NULL THEN 1 END,CASE WHEN ${prefixo}_2 IS NOT NULL THEN 2 END,CASE WHEN ${prefixo}_3 IS NOT NULL THEN 3 END],NULL)`
const campos = `id,produto,variacao,medidas,orientacoes,resultado,resultado_foto_legendas AS foto_resultado_legendas,(resultado_foto IS NOT NULL OR resultado_foto_2 IS NOT NULL OR resultado_foto_3 IS NOT NULL) AS tem_foto_resultado,${posicoesFotos("resultado_foto")} AS fotos_resultado_posicoes,versao,criado_em,atualizado_em,EXISTS(SELECT 1 FROM manuais_corte_pecas p WHERE p.manual_id=manuais_corte.id AND (p.foto IS NOT NULL OR p.foto_2 IS NOT NULL OR p.foto_3 IS NOT NULL)) AS tem_foto`
type Consulta = Pick<PoolClient,'query'>
function texto(v: unknown, nome: string, max: number, obrigatorio = false): string {
  if (typeof v !== "string" || v.trim().length > max || (obrigatorio && !v.trim())) throw new ErroRegra(400, `Informe ${nome} (até ${max} caracteres).`)
  return v.trim()
}
const nome = (v: string) => v.replace(/\s+/g, " ").toUpperCase()
export function validarFotoManual(v: unknown): {dados: Buffer; tipo: string} {
  if (!v || typeof v !== 'object') throw new ErroRegra(400, 'Selecione uma foto JPG, PNG ou WebP de até 2 MB.')
  const {base64, tipo} = v as any
  if (typeof base64 !== 'string' || base64.length > Math.ceil(limiteFoto / 3) * 4 || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) throw new ErroRegra(400, 'Foto inválida ou maior que 2 MB.')
  const dados = Buffer.from(base64, 'base64')
  const valido = tipo === 'image/png' ? dados.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')) :
    tipo === 'image/jpeg' ? dados.length >= 4 && dados[0] === 255 && dados[1] === 216 && dados[2] === 255 :
    tipo === 'image/webp' ? dados.length >= 12 && dados.toString('ascii',0,4) === 'RIFF' && dados.toString('ascii',8,12) === 'WEBP' : false
  if (!valido || dados.length > limiteFoto || dados.toString('base64') !== base64) throw new ErroRegra(400, 'Use uma foto JPG, PNG ou WebP válida, de até 2 MB.')
  return {dados, tipo}
}
function validarLegendas(v:unknown):string[]|undefined {
  if(v===undefined)return undefined
  if(!Array.isArray(v)||v.length!==3)throw new ErroRegra(400,'Informe uma legenda para cada uma das 3 fotos; use vazio nas opcionais.')
  return v.map(t=>texto(t,'a legenda da foto',200))
}
async function salvarLegendas(c:Consulta,tabela:string,id:number,legendas:string[]|undefined,removidas:boolean[],coluna='foto_legendas') {
  if(legendas===undefined&&!removidas.some(Boolean))return
  await c.query(`UPDATE ${tabela} SET ${coluna}=ARRAY[
    CASE WHEN $3 THEN '' ELSE (COALESCE($2::text[],${coluna}))[1] END,
    CASE WHEN $4 THEN '' ELSE (COALESCE($2::text[],${coluna}))[2] END,
    CASE WHEN $5 THEN '' ELSE (COALESCE($2::text[],${coluna}))[3] END] WHERE id=$1`,[id,legendas??null,...removidas])
}
const removidasPeca = (p:ReturnType<typeof validarPeca>) => [p.removerFoto,...p.fotosExtras.map(e=>e.remover)]
const removidasResultado = (m:ReturnType<typeof validarManual>) => [m.removerFotoResultado,...m.fotosResultadoExtras.map((e:{remover:boolean})=>e.remover)]
function validarFotosExtras(d: any, prefixo='foto') {
  for(const chave of Object.keys(d??{})){
    const posicao=chave.replace(/^remover_/, '').match(new RegExp(`^${prefixo}_(\\d+)$`))
    if(posicao&&![2,3].includes(Number(posicao[1])))throw new ErroRegra(400,'Use no m\u00e1ximo 3 fotos por bloco.')
  }
  return [2,3].map(posicao=>{
    const chave=`${prefixo}_${posicao}`,remover=d?.[`remover_${chave}`]
    if(remover!==undefined&&typeof remover!=='boolean')throw new ErroRegra(400,'Opção de foto inválida.')
    if(remover&&d?.[chave])throw new ErroRegra(400,'Escolha substituir ou remover a foto.')
    return {posicao,foto:d?.[chave]==null?null:validarFotoManual(d[chave]),remover:remover===true}
  })
}
async function salvarFotosExtras(c:Consulta,tabela:string,id:number,extras:ReturnType<typeof validarFotosExtras>,prefixo='foto') {
  for(const e of extras)if(e.foto||e.remover)await c.query(`UPDATE ${tabela} SET ${prefixo}_${e.posicao}=$2,${prefixo}_${e.posicao}_tipo=$3 WHERE id=$1`,[id,e.foto?.dados??null,e.foto?.tipo??null])
}
function fotosExtrasDiferentes(anterior:any,extras:ReturnType<typeof validarFotosExtras>,prefixo='foto') {
  return extras.some(e=>anterior[`${prefixo}_${e.posicao}_tipo`]!==(e.foto?.tipo??null)||(e.foto?!anterior[`${prefixo}_${e.posicao}`]?.equals(e.foto.dados):anterior[`${prefixo}_${e.posicao}`]!=null))
}
export function validarPosicaoFoto(v: unknown) {
  if(v===undefined)return null
  if(!['1','2','3'].includes(String(v)))throw new ErroRegra(400,'Escolha uma foto de 1 a 3.')
  return Number(v)
}
function validarPeca(d: any, varias: boolean) {
  const nomePeca=nome(texto(d?.nome ?? '', 'o nome da peça',100,varias))
  const id=d?.id==null?null:validarIdManual(d.id)
  const medidas = texto(d?.medidas, 'as medidas e margens', 6000, true)
  const orientacoes = texto(d?.orientacoes ?? '', 'as orientações', 6000)
  if (d?.remover_foto !== undefined && typeof d.remover_foto !== 'boolean') throw new ErroRegra(400,'Opção de foto inválida.')
  if (d?.remover_foto && d?.foto) throw new ErroRegra(400,'Escolha substituir ou remover a foto.')
  const foto = d?.foto == null ? null : validarFotoManual(d.foto)
  return {id,nome:nomePeca,medidas,orientacoes,foto,legendas:validarLegendas(d?.foto_legendas),fotosExtras:validarFotosExtras(d),removerFoto:d?.remover_foto === true}
}
export function validarManual(d: any) {
  const produto=nome(texto(d?.produto,'o nome do produto',200,true))
  const variacao=nome(texto(d?.variacao??'','a variação',100))
  if(d?.pecas!==undefined&&(!Array.isArray(d.pecas)||!d.pecas.length||d.pecas.length>6))throw new ErroRegra(400,'Informe de 1 a 6 peças no manual.')
  const entradas=d?.pecas??[d],pecas=entradas.map((p:any)=>validarPeca(p,entradas.length>1))
  if(new Set(pecas.map((p:any)=>p.nome)).size!==pecas.length)throw new ErroRegra(400,'Use um nome diferente para cada peça, como Blazer e Vestido.')
  const ids=pecas.filter((p:any)=>p.id!==null).map((p:any)=>p.id)
  if(new Set(ids).size!==ids.length)throw new ErroRegra(400,'Uma peça foi repetida no envio. Abra a ficha novamente.')
  const resultado=d?.resultado===undefined?undefined:texto(d.resultado,'o resultado e as observações gerais',6000)
  if(d?.remover_foto_resultado!==undefined&&typeof d.remover_foto_resultado!=='boolean')throw new ErroRegra(400,'Opção da foto do resultado inválida.')
  if(d?.remover_foto_resultado&&d?.foto_resultado)throw new ErroRegra(400,'Escolha substituir ou remover a foto do resultado.')
  const fotoResultado=d?.foto_resultado==null?null:validarFotoManual(d.foto_resultado)
  return {...pecas[0],produto,variacao,pecas,resultado,fotoResultado,legendasResultado:validarLegendas(d?.foto_resultado_legendas),fotosResultadoExtras:validarFotosExtras(d,"foto_resultado"),removerFotoResultado:d?.remover_foto_resultado===true}
}
export function validarIdManual(v: unknown) {
  if (!/^[1-9]\d{0,9}$/.test(String(v)) || Number(v)>2147483647) throw new ErroRegra(400,'Manual inválido.')
  return Number(v)
}
function versao(v: unknown) {
  if (!Number.isInteger(v) || Number(v)<0 || Number(v)>2147483647) throw new ErroRegra(400,'Versão inválida. Abra a ficha novamente.')
  return Number(v)
}
export async function prepararManuaisCorte() {
  const c=await db.connect()
  try {
    await c.query('BEGIN');await c.query('SELECT pg_advisory_xact_lock(1129271892,108)')
    await c.query(`CREATE TABLE IF NOT EXISTS manuais_corte (
      id SERIAL PRIMARY KEY,chave_envio UUID NOT NULL UNIQUE,produto TEXT NOT NULL,variacao TEXT NOT NULL DEFAULT '',
      medidas TEXT NOT NULL,orientacoes TEXT NOT NULL DEFAULT '',foto BYTEA,foto_tipo TEXT,
      versao INTEGER NOT NULL DEFAULT 0,criado_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      atualizado_em TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,arquivado_em TIMESTAMPTZ,
      CHECK ((foto IS NULL)=(foto_tipo IS NULL)),CHECK(foto IS NULL OR octet_length(foto)<=2097152),
      CHECK(foto_tipo IS NULL OR foto_tipo IN ('image/jpeg','image/png','image/webp'))
    )`)
    await c.query(`ALTER TABLE manuais_corte
      ADD COLUMN IF NOT EXISTS duplicado_de INTEGER REFERENCES manuais_corte(id),
      ADD COLUMN IF NOT EXISTS versao_origem INTEGER,
      ADD COLUMN IF NOT EXISTS resultado TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS resultado_foto BYTEA CHECK(resultado_foto IS NULL OR octet_length(resultado_foto)<=2097152),
      ADD COLUMN IF NOT EXISTS resultado_foto_tipo TEXT CHECK(resultado_foto_tipo IS NULL OR resultado_foto_tipo IN ('image/jpeg','image/png','image/webp'))`)
    await c.query(`DO $$ BEGIN
      IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='manuais_corte'::regclass AND conname='manuais_resultado_foto_par') THEN
        ALTER TABLE manuais_corte ADD CONSTRAINT manuais_resultado_foto_par CHECK((resultado_foto IS NULL)=(resultado_foto_tipo IS NULL));
      END IF;
    END $$`)
    await c.query("CREATE UNIQUE INDEX IF NOT EXISTS manuais_corte_nome_idx ON manuais_corte(produto,variacao) WHERE arquivado_em IS NULL")
    await c.query(`CREATE TABLE IF NOT EXISTS manuais_corte_pecas (
      id SERIAL PRIMARY KEY,manual_id INTEGER NOT NULL REFERENCES manuais_corte(id),ordem INTEGER NOT NULL,
      nome TEXT NOT NULL DEFAULT '',medidas TEXT NOT NULL,orientacoes TEXT NOT NULL DEFAULT '',foto BYTEA,foto_tipo TEXT,
      UNIQUE(manual_id,ordem) DEFERRABLE INITIALLY DEFERRED,
      CHECK ((foto IS NULL)=(foto_tipo IS NULL)),CHECK(foto IS NULL OR octet_length(foto)<=2097152),
      CHECK(foto_tipo IS NULL OR foto_tipo IN ('image/jpeg','image/png','image/webp'))
    )`)
    for(const [tabela,prefixo] of [['manuais_corte','resultado_foto'],['manuais_corte_pecas','foto']]){
      const colunaLegendas=prefixo==='foto'?'foto_legendas':'resultado_foto_legendas'
      await c.query(`ALTER TABLE ${tabela} ADD COLUMN IF NOT EXISTS ${colunaLegendas} TEXT[] NOT NULL DEFAULT ARRAY['','',''] CHECK(cardinality(${colunaLegendas})=3)`)
      for(const n of [2,3]){
        const coluna=`${prefixo}_${n}`
        await c.query(`ALTER TABLE ${tabela} ADD COLUMN IF NOT EXISTS ${coluna} BYTEA CHECK(${coluna} IS NULL OR octet_length(${coluna})<=2097152),
          ADD COLUMN IF NOT EXISTS ${coluna}_tipo TEXT CHECK(${coluna}_tipo IS NULL OR ${coluna}_tipo IN ('image/jpeg','image/png','image/webp'))`)
        await c.query(`DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='${tabela}'::regclass AND conname='${coluna}_par') THEN
          ALTER TABLE ${tabela} ADD CONSTRAINT ${coluna}_par CHECK((${coluna} IS NULL)=(${coluna}_tipo IS NULL)); END IF; END $$`)
      }
    }
    // Migração idempotente: a ficha antiga se torna a primeira peça, com a mesma foto.
    await c.query(`INSERT INTO manuais_corte_pecas(manual_id,ordem,medidas,orientacoes,foto,foto_tipo)
      SELECT id,0,medidas,orientacoes,foto,foto_tipo FROM manuais_corte m
      WHERE NOT EXISTS(SELECT 1 FROM manuais_corte_pecas p WHERE p.manual_id=m.id)`)
    await c.query('ALTER TABLE manuais_corte ENABLE ROW LEVEL SECURITY')
    await c.query('ALTER TABLE manuais_corte_pecas ENABLE ROW LEVEL SECURITY');await c.query('COMMIT')
  } catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
}
export async function listarManuais(busca: unknown = '', produto: unknown = '') {
  const termo=texto(busca,'a busca',200), exato=nome(texto(produto,'o produto',200))
  const r=await db.query(`SELECT id,produto,variacao,versao,atualizado_em,
    (resultado_foto IS NOT NULL OR resultado_foto_2 IS NOT NULL OR resultado_foto_3 IS NOT NULL) AS tem_foto_resultado,${posicoesFotos("resultado_foto")} AS fotos_resultado_posicoes,
    (SELECT p.id FROM manuais_corte_pecas p WHERE p.manual_id=manuais_corte.id AND (p.foto IS NOT NULL OR p.foto_2 IS NOT NULL OR p.foto_3 IS NOT NULL) ORDER BY p.ordem LIMIT 1) AS foto_peca_id,
    (SELECT CASE WHEN p.foto IS NOT NULL THEN 1 WHEN p.foto_2 IS NOT NULL THEN 2 ELSE 3 END FROM manuais_corte_pecas p WHERE p.manual_id=manuais_corte.id AND (p.foto IS NOT NULL OR p.foto_2 IS NOT NULL OR p.foto_3 IS NOT NULL) ORDER BY p.ordem LIMIT 1) AS foto_peca_posicao,
    EXISTS(SELECT 1 FROM manuais_corte_pecas p WHERE p.manual_id=manuais_corte.id AND (p.foto IS NOT NULL OR p.foto_2 IS NOT NULL OR p.foto_3 IS NOT NULL)) AS tem_foto,
    ARRAY(SELECT nome FROM manuais_corte_pecas p WHERE p.manual_id=manuais_corte.id ORDER BY ordem) AS nomes_pecas FROM manuais_corte
    WHERE arquivado_em IS NULL AND ($1='' OR produto=$1) AND ($2='' OR strpos(upper(produto||' '||variacao),upper($2))>0)
    ORDER BY produto,variacao,id LIMIT 101`,[exato,termo])
  return {manuais:r.rows.slice(0,100),tem_mais:r.rows.length>100}
}
async function lerManual(c:Consulta,id:number) {
  const m=(await c.query(`SELECT ${campos} FROM manuais_corte WHERE id=$1 AND arquivado_em IS NULL`,[id])).rows[0]
  if(!m)throw new ErroRegra(404,'Manual não encontrado ou arquivado.')
  m.pecas=(await c.query(`SELECT id,nome,medidas,orientacoes,foto_legendas,(foto IS NOT NULL OR foto_2 IS NOT NULL OR foto_3 IS NOT NULL) AS tem_foto,${posicoesFotos('foto')} AS fotos_posicoes FROM manuais_corte_pecas WHERE manual_id=$1 ORDER BY ordem`,[id])).rows
  return m
}
export async function obterManual(id: number) {
  const c=await db.connect()
  try{
    await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
    const m=await lerManual(c,id);await c.query('COMMIT');return m
  }catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
}
export async function fotoManual(id:number,pecaId:number|null=null,posicao:number|null=null) {
  const fotos=(await db.query(`SELECT p.foto,p.foto_tipo,p.foto_2,p.foto_2_tipo,p.foto_3,p.foto_3_tipo FROM manuais_corte_pecas p JOIN manuais_corte m ON m.id=p.manual_id
    WHERE m.id=$1 AND m.arquivado_em IS NULL AND ($2::integer IS NULL OR p.id=$2) ORDER BY p.ordem LIMIT 1`,[id,pecaId])).rows[0]
  return selecionarFoto(fotos,'foto',posicao)
}
export async function fotoResultadoManual(id:number,posicao:number|null=null) {
  const fotos=(await db.query('SELECT resultado_foto,resultado_foto_tipo,resultado_foto_2,resultado_foto_2_tipo,resultado_foto_3,resultado_foto_3_tipo FROM manuais_corte WHERE id=$1 AND arquivado_em IS NULL',[id])).rows[0]
  return selecionarFoto(fotos,'resultado_foto',posicao)
}
function selecionarFoto(fotos:any,prefixo:string,posicao:number|null) {
  if(posicao!==null&&![1,2,3].includes(posicao))throw new ErroRegra(400,'Foto inválida.')
  for(const n of posicao===null?[1,2,3]:[posicao]){
    const chave=prefixo+(n===1?'':'_'+n)
    if(fotos?.[chave])return {foto:fotos[chave],foto_tipo:fotos[chave+'_tipo']}
  }
  throw new ErroRegra(404,'Foto não encontrada.')
}
function conflito(e: any): never {
  if(e?.code==='23505')throw new ErroRegra(409,'Já existe um manual para este produto e variação. Edite a ficha existente.')
  throw e
}
export async function criarManual(d: any) {
  const m=validarManual(d)
  if(typeof d?.chave_envio!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(d.chave_envio))throw new ErroRegra(400,'Identificação de envio inválida. Reabra o cadastro.')
  if(m.pecas.some((p:any)=>p.id!==null))throw new ErroRegra(400,'Uma ficha nova não pode usar peças de outro manual.')
  const c=await db.connect()
  try {
    await c.query('BEGIN')
    const r=await c.query(`INSERT INTO manuais_corte(chave_envio,produto,variacao,medidas,orientacoes,resultado,resultado_foto,resultado_foto_tipo)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(chave_envio) DO NOTHING RETURNING id`,
      [d.chave_envio,m.produto,m.variacao,m.medidas,m.orientacoes,m.resultado??'',m.fotoResultado?.dados??null,m.fotoResultado?.tipo??null])
    let id=r.rows[0]?.id
    if(id){await salvarLegendas(c,"manuais_corte",id,m.legendasResultado,removidasResultado(m),"resultado_foto_legendas");await salvarFotosExtras(c,"manuais_corte",id,m.fotosResultadoExtras,"resultado_foto");for(const [ordem,p] of m.pecas.entries())await inserirPeca(c,id,ordem,p)}
    else{
      const anterior=(await c.query('SELECT * FROM manuais_corte WHERE chave_envio=$1 FOR UPDATE',[d.chave_envio])).rows[0]
      const anteriores=anterior?(await c.query('SELECT * FROM manuais_corte_pecas WHERE manual_id=$1 ORDER BY ordem',[anterior.id])).rows:[]
      if(!anterior||anterior.arquivado_em||anterior.produto!==m.produto||anterior.variacao!==m.variacao||anterior.resultado!==(m.resultado??'')||
        JSON.stringify(anterior.resultado_foto_legendas)!==JSON.stringify((m.legendasResultado??['','','']).map((t:string,i:number)=>removidasResultado(m)[i]?'':t))||fotosExtrasDiferentes(anterior,m.fotosResultadoExtras,'resultado_foto')||anterior.resultado_foto_tipo!==(m.fotoResultado?.tipo??null)||(m.fotoResultado?!anterior.resultado_foto?.equals(m.fotoResultado.dados):anterior.resultado_foto!=null)||
        anteriores.length!==m.pecas.length||m.pecas.some((p:any,i:number)=>{
        const a=anteriores[i];return JSON.stringify(a.foto_legendas)!==JSON.stringify((p.legendas??['','','']).map((t:string,i:number)=>removidasPeca(p)[i]?'':t))||fotosExtrasDiferentes(a,p.fotosExtras)||a.nome!==p.nome||a.medidas!==p.medidas||a.orientacoes!==p.orientacoes||a.foto_tipo!==(p.foto?.tipo??null)||(p.foto?!a.foto?.equals(p.foto.dados):a.foto!=null)
      }))throw new ErroRegra(409,'Este envio já foi usado com outros dados. Abra a ficha existente antes de tentar novamente.')
      id=anterior.id
    }
    const salvo=await lerManual(c,id);await c.query('COMMIT');return salvo
  }catch(e){await c.query('ROLLBACK');conflito(e)}finally{c.release()}
}
async function inserirPeca(c:Consulta,id:number,ordem:number,p:any){
  const r=await c.query('INSERT INTO manuais_corte_pecas(manual_id,ordem,nome,medidas,orientacoes,foto,foto_tipo) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id',[id,ordem,p.nome,p.medidas,p.orientacoes,p.foto?.dados??null,p.foto?.tipo??null])
  await salvarFotosExtras(c,"manuais_corte_pecas",r.rows[0].id,p.fotosExtras)
  await salvarLegendas(c,"manuais_corte_pecas",r.rows[0].id,p.legendas,removidasPeca(p))
}
export async function atualizarManual(id: number,d: any) {
  const m=validarManual(d),v=versao(d?.versao),c=await db.connect()
  try {
    await c.query('BEGIN')
    const r=await c.query(`UPDATE manuais_corte SET produto=$2,variacao=$3,medidas=$4,orientacoes=$5,
      resultado=COALESCE($7::text,resultado),
      resultado_foto=CASE WHEN $8 THEN $9::bytea ELSE resultado_foto END,
      resultado_foto_tipo=CASE WHEN $8 THEN $10::text ELSE resultado_foto_tipo END,
      versao=versao+1,atualizado_em=CURRENT_TIMESTAMP WHERE id=$1 AND versao=$6 AND arquivado_em IS NULL RETURNING id`,
      [id,m.produto,m.variacao,m.medidas,m.orientacoes,v,m.resultado??null,m.removerFotoResultado||!!m.fotoResultado,m.fotoResultado?.dados??null,m.fotoResultado?.tipo??null])
    if(!r.rows[0])throw new ErroRegra(412,'A ficha foi alterada ou arquivada em outra tela. Seus campos foram mantidos; abra o manual novamente para conferir.')
    await salvarFotosExtras(c,'manuais_corte',id,m.fotosResultadoExtras,'resultado_foto')
    await salvarLegendas(c,'manuais_corte',id,m.legendasResultado,removidasResultado(m),'resultado_foto_legendas')
    const anteriores=(await c.query('SELECT id FROM manuais_corte_pecas WHERE manual_id=$1 ORDER BY ordem',[id])).rows.map(p=>p.id)
    if(d.pecas===undefined){
      if(anteriores.length!==1)throw new ErroRegra(400,'Este manual tem várias peças. Atualize a página antes de editar.')
      m.pecas[0].id=anteriores[0]
    }
    for(const p of m.pecas)if(p.id!==null&&!anteriores.includes(p.id))throw new ErroRegra(400,'A peça não pertence a este manual. Abra a ficha novamente.')
    const mantidos=m.pecas.filter((p:any)=>p.id!==null).map((p:any)=>p.id)
    await c.query('DELETE FROM manuais_corte_pecas WHERE manual_id=$1 AND NOT(id=ANY($2::integer[]))',[id,mantidos])
    for(const [ordem,p] of m.pecas.entries()){
      if(p.id===null){await inserirPeca(c,id,ordem,p);continue}
      const mudar=p.removerFoto||!!p.foto
      await c.query(`UPDATE manuais_corte_pecas SET ordem=$3,nome=$4,medidas=$5,orientacoes=$6,
        foto=CASE WHEN $7 THEN $8::bytea ELSE foto END,foto_tipo=CASE WHEN $7 THEN $9::text ELSE foto_tipo END WHERE manual_id=$1 AND id=$2`,
        [id,p.id,ordem,p.nome,p.medidas,p.orientacoes,mudar,p.foto?.dados??null,p.foto?.tipo??null])
      await salvarFotosExtras(c,"manuais_corte_pecas",p.id,p.fotosExtras)
      await salvarLegendas(c,"manuais_corte_pecas",p.id,p.legendas,removidasPeca(p))
    }
    const salvo=await lerManual(c,id);await c.query('COMMIT');return salvo
  }catch(e){await c.query('ROLLBACK');conflito(e)}finally{c.release()}
}
export async function arquivarManual(id:number,d:any) {
  const r=await db.query('UPDATE manuais_corte SET arquivado_em=CURRENT_TIMESTAMP,atualizado_em=CURRENT_TIMESTAMP,versao=versao+1 WHERE id=$1 AND versao=$2 AND arquivado_em IS NULL RETURNING id',[id,versao(d?.versao)])
  if(!r.rows.length)throw new ErroRegra(412,'A ficha mudou. Atualize antes de arquivar.')
  return {arquivado:true}
}
export async function duplicarManual(id:number,d:any){
  const produto=nome(texto(d?.produto,'o nome do produto',200,true)),variacao=nome(texto(d?.variacao??'','a versão',100)),v=versao(d?.versao)
  if(typeof d?.chave_envio!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(d.chave_envio))throw new ErroRegra(400,'Identificação de envio inválida. Reabra a duplicação.')
  const c=await db.connect()
  async function reenviado(){
    const anterior=(await c.query('SELECT id,produto,variacao,duplicado_de,versao_origem,arquivado_em FROM manuais_corte WHERE chave_envio=$1 FOR UPDATE',[d.chave_envio])).rows[0]
    if(!anterior)return null
    if(anterior.arquivado_em||anterior.produto!==produto||anterior.variacao!==variacao||anterior.duplicado_de!==id||anterior.versao_origem!==v)throw new ErroRegra(409,'Este envio já foi usado. Confira a ficha existente antes de duplicar novamente.')
    return lerManual(c,anterior.id)
  }
  try{
    await c.query('BEGIN')
    let salvo=await reenviado()
    if(!salvo){
      const origem=(await c.query('SELECT id FROM manuais_corte WHERE id=$1 AND versao=$2 AND arquivado_em IS NULL FOR SHARE',[id,v])).rows[0]
      if(!origem)throw new ErroRegra(412,'O manual original mudou ou foi arquivado. Atualize a lista antes de duplicar.')
      const r=await c.query(`INSERT INTO manuais_corte(chave_envio,produto,variacao,medidas,orientacoes,resultado,resultado_foto,resultado_foto_tipo,duplicado_de,versao_origem)
        SELECT $1,$2,$3,medidas,orientacoes,resultado,resultado_foto,resultado_foto_tipo,id,$5 FROM manuais_corte WHERE id=$4
        ON CONFLICT(chave_envio) DO NOTHING RETURNING id`,[d.chave_envio,produto,variacao,id,v])
      if(r.rows[0]){
        await c.query(`INSERT INTO manuais_corte_pecas(manual_id,ordem,nome,medidas,orientacoes,foto,foto_tipo)
          SELECT $1,ordem,nome,medidas,orientacoes,foto,foto_tipo FROM manuais_corte_pecas WHERE manual_id=$2`,[r.rows[0].id,id])
        for(const [tabela,prefixo] of [['manuais_corte','resultado_foto'],['manuais_corte_pecas','foto']]){
          const campos=[prefixo==='foto'?'foto_legendas':'resultado_foto_legendas',...[2,3].flatMap(n=>[`${prefixo}_${n}`,`${prefixo}_${n}_tipo`])]
          const condicao=tabela==='manuais_corte'?'destino.id=$1 AND origem.id=$2':'destino.manual_id=$1 AND origem.manual_id=$2 AND destino.ordem=origem.ordem'
          await c.query(`UPDATE ${tabela} destino SET ${campos.map(c=>`${c}=origem.${c}`).join(',')} FROM ${tabela} origem WHERE ${condicao}`,[r.rows[0].id,id])
        }
        salvo=await lerManual(c,r.rows[0].id)
      }else salvo=await reenviado()
    }
    await c.query('COMMIT');return salvo
  }catch(e){await c.query('ROLLBACK');conflito(e)}finally{c.release()}
}
