const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const {Pool}=require('pg'),fs=require('node:fs')
const {executar}=require('../scripts/backup-lib.cjs')
test('login e permissões reais com PostgreSQL isolado, sessões persistentes e ambiente separado',{timeout:180000},async()=>{
  const nome='corte-acesso-fixture-'+crypto.randomBytes(8).toString('hex'),senha=crypto.randomBytes(32).toString('hex')
  let criado=false,pool,servidor,servidorTeste,servidorPrimeiro
  try {
    await executar('docker',['run','--detach','--rm','--name',nome,'--label','controle-corte.acesso-test=true','--publish','127.0.0.1::5432','--tmpfs','/var/lib/postgresql/data:rw,nosuid,nodev,size=268435456','--env','POSTGRES_PASSWORD','--env','POSTGRES_USER=acesso_fixture','--env','POSTGRES_DB=acesso_fixture','postgres:17'],{env:{POSTGRES_PASSWORD:senha}});criado=true
    for(let i=0;;i++){try{await executar('docker',['exec',nome,'pg_isready','-h','127.0.0.1','-U','acesso_fixture','-d','acesso_fixture']);break}catch{if(i>=40)throw Error('Postgres indisponível');await new Promise(r=>setTimeout(r,500))}}
    const porta=Number((await executar('docker',['port',nome,'5432/tcp'])).trim().split(':').pop())
    pool=new Pool({host:'127.0.0.1',port:porta,user:'acesso_fixture',password:senha,database:'acesso_fixture',ssl:false})
    // A aplicação inteira usa somente este banco descartável. Não carregar .env da empresa.
    require.cache[require.resolve('../dist/database-pg')]={exports:{__esModule:true,default:pool}}
    await pool.query(fs.readFileSync('scripts/schema-teste.sql','utf8'))
    for(const [mod,fn] of [['historico-admin','prepararHistoricoAdmin'],['sankhya-preparacao','prepararCorrespondenciasSankhya'],['sankhya-nomes','prepararNomesSankhya'],['trabalho-corte','prepararTrabalhosCorte'],['tecidos-defeitos','prepararTecidosDefeitos'],['manuais-corte','prepararManuaisCorte'],['solicitacoes-correcao','prepararSolicitacoesCorrecao'],['avisos','prepararAvisos']])await require('../dist/services/'+mod)[fn]()
    for(const [mod,fn] of [['sankhya-lancamentos','prepararLancamentosSankhya'],['sankhya-acompanhamento','prepararAcompanhamentoSankhya']])await require('../dist/routes/'+mod+'.routes')[fn]()
    const {criarHashSenha}=require('../dist/services/senhas'),{criarAutenticacao}=require('../dist/services/autenticacao'),{criarAplicacao}=require('../dist/app')
    const senhas={admin:'Administrador teste 2026!',equipe:'Equipe teste forte 2026!',teste:'Somente para testes 2026!'},cred={}
    for(const k of Object.keys(senhas))cred[k]=await criarHashSenha(senhas[k])
    const auth=criarAutenticacao(pool,cred,'producao');await auth.preparar()
    const ouvir=app=>new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s))})
    servidor=await ouvir(criarAplicacao(auth))
    const base=`http://127.0.0.1:${servidor.address().port}`
    const req=async(p,method='GET',body,cookie,origin=base,url=base)=>{
      const r=await fetch(url+p,{method,redirect:'manual',headers:{...(body?{'Content-Type':'application/json'}:{}),...(method==='GET'?{}:{Origin:origin}),...(cookie?{Cookie:cookie}:{})},body:body&&method!=='GET'?JSON.stringify(body):undefined})
      const texto=await r.text();let data;try{data=JSON.parse(texto)}catch{data=texto}
      return {status:r.status,data,headers:r.headers,cookie:r.headers.get('set-cookie')?.split(';')[0]}
    }
    assert.equal((await req('/')).status,302);assert.equal((await req('/login.html')).status,200)
    assert.equal((await req('/cortes')).status,401);assert.equal((await req('/manuais-corte/1/foto')).status,401)
    assert.equal((await req('/auth/entrar','POST',{login:'admin',senha:senhas.admin},null,'https://outro.example')).status,403)
    assert.equal((await req('/auth/entrar','POST',{login:'teste',senha:senhas.teste})).status,401)
    const login=async k=>req('/auth/entrar','POST',{login:k,senha:senhas[k]})
    const equipe=await login('equipe'),admin=await login('admin')
    assert.equal(equipe.status,200);assert.equal(admin.status,200);assert.match(equipe.headers.get('set-cookie'),/HttpOnly/);assert.match(equipe.headers.get('set-cookie'),/SameSite=Strict/)
    assert.equal((await req('/auth/sessao','GET',null,equipe.cookie)).data.perfil,'equipe')
    const pagina=await req('/index.html','GET',null,equipe.cookie);assert.equal(pagina.status,200);assert.match(pagina.data,/data-perfil="equipe"/);assert.match(pagina.headers.get('cache-control'),/no-store/)
    assert.equal((await req('/admin.html','GET',null,equipe.cookie)).status,302)
    assert.equal((await req('/HISTORICO-ADMIN','GET',null,equipe.cookie)).status,403)
    assert.equal((await req('/ADMIN/NOMENCLATURAS','GET',null,equipe.cookie)).status,403)
    for(const p of ['/ADMIN.HTML','/%61dmin.html','/admin.html/'])assert.notEqual((await req(p,'GET',null,equipe.cookie)).status,200)
    for(const [p,m] of [['/cortes/1','DELETE'],['/producao/1','PUT'],['/cortes/1/reabrir-itens','POST'],['/cortes/1/trabalhos/1','PUT'],['/sankhya/nomenclaturas','PUT'],['/historico-admin','GET']])assert.equal((await req(p,m,{},equipe.cookie)).status,403,`${m} ${p}`)
    const novoManual=await req('/manuais-corte','POST',{chave_envio:crypto.randomUUID(),produto:'MANUAL EQUIPE',medidas:'60 cm',foto_legendas:['Frente','','']},equipe.cookie)
    assert.equal(novoManual.status,201);const fichaEquipe=novoManual.data.manual
    assert.equal((await req(`/manuais-corte/${fichaEquipe.id}`,'PUT',{produto:fichaEquipe.produto,versao:0,pecas:[{...fichaEquipe.pecas[0],medidas:'65 cm'}]},equipe.cookie)).status,200)
    const copiaEquipe=await req(`/manuais-corte/${fichaEquipe.id}/duplicar`,'POST',{produto:fichaEquipe.produto,variacao:'COPIA',versao:1,chave_envio:crypto.randomUUID()},equipe.cookie);assert.equal(copiaEquipe.status,201)
    assert.equal((await req(`/manuais-corte/${fichaEquipe.id}`,'DELETE',{versao:1},equipe.cookie)).status,403)
    assert.equal((await req('/manuais-corte','POST',{chave_envio:crypto.randomUUID(),produto:'NAO SALVAR',medidas:'60 cm'},equipe.cookie,'https://outro.example')).status,403)
    assert.equal((await req('/nomenclaturas/sugestoes?tipo=cortes','GET',null,equipe.cookie)).status,200)
    assert.equal((await req('/cortes','POST',{numero:1,produto:'PRODUTO TESTE',mesa:'MESA 1'},equipe.cookie)).status,201)
    assert.equal((await req('/cortes','POST',{numero:2,produto:'BLOQUEADO',mesa:'MESA 2'},equipe.cookie,'https://outro.example')).status,403)
    assert.equal((await req('/cortes/1/trabalhos','POST',{operador:'OPERADOR TESTE',turno:'1º TURNO'},equipe.cookie)).status,201)
    assert.equal((await req('/cortes/1/produto','PUT',{produto:'PRODUTO CORRIGIDO',produto_anterior:'PRODUTO TESTE',responsavel:'RESPONSAVEL',motivo:'Ajuste no teste isolado'},admin.cookie)).status,200)
    assert.equal((await pool.query('SELECT acesso_login FROM historico_admin')).rows[0].acesso_login,'admin')
    assert.equal((await pool.query('SELECT COUNT(*)::int n FROM cortes')).rows[0].n,1)
    assert.equal((await req('/cortes','POST',{numero:2,produto:'CORTE PENDENTE',mesa:'MESA 2'},equipe.cookie)).status,201)
    const ontem=(await pool.query("SELECT TO_CHAR((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date-1,'YYYY-MM-DD') AS dia")).rows[0].dia
    const antigo=await req('/cortes/2/trabalhos','POST',{operador:'OPERADOR ANTERIOR',turno:'1 TURNO',inicio_real:{data:ontem,hora_inicio:'06:00'}},equipe.cookie)
    assert.equal(antigo.status,201);assert.equal(antigo.data.trabalho.dias_pendente,1)
    const tentativa=await req('/cortes/2/trabalhos','POST',{operador:'NOVO OPERADOR',turno:'1 TURNO'},equipe.cookie)
    assert.equal(tentativa.status,200);assert.equal(tentativa.data.novo,false);assert.equal(tentativa.data.trabalho.id,antigo.data.trabalho.id);assert.equal(tentativa.data.trabalho.dias_pendente,1)
    const pendente=(await req('/cortes/2/trabalhos','GET',null,equipe.cookie)).data.trabalhos[0];assert.equal(pendente.dias_pendente,1)
    const {obterLembretesExpediente}=require('../dist/services/lembrete-expediente')
    const momentoAviso=new Date(ontem+'T18:45:00Z');while([0,6].includes(momentoAviso.getUTCDay()))momentoAviso.setUTCDate(momentoAviso.getUTCDate()+1);if(momentoAviso.getUTCDay()===5)momentoAviso.setUTCHours(17)
    const antesSaida=await obterLembretesExpediente(momentoAviso,true,pool);assert.ok(antesSaida[0].trabalhos.some(t=>t.numero_corte===2))
    const lancada=await req('/producao','POST',{numero_corte:2,data:ontem,turno:pendente.turno,operador:pendente.operador,hora_inicio:pendente.hora_inicio,hora_fim:'15:00',folha_inicio:0,folha_parou:10,status:'EM PRODUÇÃO',trabalho_id:pendente.id,trabalho_versao:pendente.versao,producao_base_id:''},equipe.cookie)
    assert.equal(lancada.status,201)
    const depoisSaida=await obterLembretesExpediente(momentoAviso,true,pool);assert.equal(depoisSaida.some(a=>a.trabalhos.some(t=>t.numero_corte===2)),false)
    const novoInicio=await req('/cortes/2/trabalhos','POST',{operador:'NOVO OPERADOR',turno:'1 TURNO'},equipe.cookie);assert.equal(novoInicio.status,201);assert.equal(novoInicio.data.trabalho.dias_pendente,0)
    assert.equal((await req('/avisos')).status,401)
    assert.equal((await req('/admin/avisos','GET',null,equipe.cookie)).status,403)
    assert.equal((await req('/admin/avisos','POST',{},equipe.cookie)).status,403)
    assert.equal((await req('/admin/avisos/configuracao','PUT',{},equipe.cookie)).status,403)
    const inicialAvisos=(await req('/admin/avisos','GET',null,admin.cookie)).data.configuracao
    assert.deepEqual(inicialAvisos.horarios,['06:00','07:30']);assert.equal(inicialAvisos.dias_uteis,true)
    const configAvisos={...inicialAvisos,ativo:false,som:false,titulo:'Frase atualizada pela administração',descricao:'Confira a mesa.',horarios:['11:20','07:45']}
    assert.equal((await req('/admin/avisos/configuracao','PUT',configAvisos,admin.cookie)).status,200)
    assert.equal((await req('/admin/avisos/configuracao','PUT',configAvisos,admin.cookie)).status,409)
    await require('../dist/services/avisos').prepararAvisos()
    assert.equal((await req('/avisos','GET',null,equipe.cookie)).data.configuracao.titulo,configAvisos.titulo)
    const mensagem={chave_envio:crypto.randomUUID(),titulo:'Aviso de teste isolado',mensagem:'<script>Conteúdo literal</script>',duracao:60,agendamento:null}
    const avulsos=await Promise.all([req('/admin/avisos','POST',mensagem,admin.cookie),req('/admin/avisos','POST',mensagem,admin.cookie)])
    assert.deepEqual(avulsos.map(r=>r.status),[201,201]);assert.equal(avulsos[0].data.aviso.id,avulsos[1].data.aviso.id)
    assert.equal((await req('/admin/avisos','POST',{...mensagem,mensagem:'Outra mensagem com a mesma chave'},admin.cookie)).status,409)
    const ativosAvisos=(await req('/avisos','GET',null,equipe.cookie)).data.ativos
    assert.equal(ativosAvisos.length,1);assert.equal(ativosAvisos[0].mensagem,mensagem.mensagem);assert.equal(ativosAvisos[0].som,false)
    const idAviso=avulsos[0].data.aviso.id
    assert.equal((await req('/admin/avisos/'+idAviso,'DELETE',null,equipe.cookie)).status,403)
    assert.equal((await req('/admin/avisos/'+idAviso,'DELETE',null,admin.cookie)).status,200)
    assert.equal((await req('/avisos','GET',null,equipe.cookie)).data.ativos.filter(a=>a.tipo!=='expediente').length,0)
    const futuro=(await pool.query("SELECT TO_CHAR((NOW() AT TIME ZONE 'America/Sao_Paulo')+INTERVAL '1 day','YYYY-MM-DD\"T\"HH24:MI') AS horario")).rows[0].horario
    const agendado=await req('/admin/avisos','POST',{...mensagem,chave_envio:crypto.randomUUID(),agendamento:futuro},admin.cookie)
    assert.equal(agendado.status,201)
    const idAgendado=agendado.data.aviso.id
    assert.equal((await pool.query("SELECT TO_CHAR(inicio_em AT TIME ZONE 'America/Sao_Paulo','YYYY-MM-DD\"T\"HH24:MI') AS horario FROM avisos_avulsos WHERE id=$1",[idAgendado])).rows[0].horario,futuro)
    assert.equal((await req('/avisos','GET',null,equipe.cookie)).data.ativos.filter(a=>a.tipo!=='expediente').length,0)
    assert.equal((await req('/admin/avisos','POST',{...mensagem,chave_envio:crypto.randomUUID(),agendamento:'2020-01-01T08:00'},admin.cookie)).status,400)
    await pool.query("UPDATE avisos_avulsos SET inicio_em=NOW()-INTERVAL '1 minute',fim_em=NOW()+INTERVAL '59 minutes' WHERE id=$1",[idAgendado])
    assert.equal((await req('/avisos','GET',null,equipe.cookie)).data.ativos[0].id,'avulso:'+idAgendado)
    await pool.query("UPDATE avisos_avulsos SET fim_em=NOW()-INTERVAL '1 second' WHERE id=$1",[idAgendado])
    assert.equal((await req('/avisos','GET',null,equipe.cookie)).data.ativos.filter(a=>a.tipo!=='expediente').length,0)
    await pool.query("UPDATE avisos_config SET ativo=TRUE,dias_uteis=FALSE,som=TRUE,horarios=ARRAY[TO_CHAR((NOW()-INTERVAL '1 minute') AT TIME ZONE 'America/Sao_Paulo','HH24:MI')] WHERE id=1")
    assert.equal((await req('/avisos','GET',null,equipe.cookie)).data.ativos[0].tipo,'turno')
    await pool.query('UPDATE avisos_config SET dias_uteis=TRUE WHERE id=1')
    const diaUtil=(await pool.query("SELECT EXTRACT(ISODOW FROM (NOW()-INTERVAL '1 minute') AT TIME ZONE 'America/Sao_Paulo')<=5 AS util")).rows[0].util
    assert.equal((await req('/avisos','GET',null,equipe.cookie)).data.ativos.filter(a=>a.tipo!=='expediente').length,diaUtil?1:0)
    await pool.query("UPDATE avisos_config SET horarios=ARRAY[TO_CHAR((NOW()-INTERVAL '61 minutes') AT TIME ZONE 'America/Sao_Paulo','HH24:MI')] WHERE id=1")
    assert.equal((await req('/avisos','GET',null,equipe.cookie)).data.ativos.filter(a=>a.tipo!=='expediente').length,0)
    const trabalho=(await req('/cortes/1/trabalhos','GET',null,equipe.cookie)).data.trabalhos[0]
    const horario={hora_inicio:'00:00',versao:trabalho.versao,responsavel:'OPERADOR TESTE',motivo:'Horário real de início incorreto'}
    assert.equal((await req('/producao','POST',{corrigir_inicio:true},equipe.cookie)).status,403)
    for(const extra of [{operador:'OUTRO'},{turno:'2º TURNO'},{data:'2020-01-01'},{status:'CANCELADO'}])assert.equal((await req(`/cortes/1/trabalhos/${trabalho.id}/horario`,'PUT',{...horario,...extra},equipe.cookie)).status,403)
    assert.equal((await req(`/cortes/1/trabalhos/${trabalho.id}/horario`,'PUT',{...horario,hora_inicio:'25:00'},equipe.cookie)).status,400)
    const corrigido=await req(`/cortes/1/trabalhos/${trabalho.id}/horario`,'PUT',horario,equipe.cookie)
    assert.equal(corrigido.status,200);assert.equal(corrigido.data.trabalho.hora_inicio,'00:00');assert.equal(corrigido.data.trabalho.data,trabalho.data);assert.equal(corrigido.data.trabalho.operador,trabalho.operador);assert.equal(corrigido.data.trabalho.turno,trabalho.turno);assert.equal(corrigido.data.trabalho.status,'EM_TRABALHO')
    assert.equal((await req(`/cortes/1/trabalhos/${trabalho.id}/horario`,'PUT',horario,equipe.cookie)).status,412)
    const auditoria=(await pool.query("SELECT * FROM historico_admin WHERE acao='CORRECAO_INICIO'")).rows[0]
    assert.equal(auditoria.acesso_login,'equipe');assert.equal(auditoria.responsavel,'OPERADOR TESTE');assert.equal(auditoria.antes.operador,auditoria.depois.operador)
    const corpoPedido={chave_envio:crypto.randomUUID(),numero_corte:1,solicitante:'PESSOA TESTE',descricao:'A folha final foi informada errada.'}
    assert.equal((await req('/solicitacoes-correcao','POST',corpoPedido)).status,401)
    assert.equal((await req('/solicitacoes-correcao/resumo')).status,401)
    assert.equal((await req('/solicitacoes-correcao/caixa?filtro=novas')).status,401)
    assert.equal((await req('/admin/solicitacoes-correcao','GET',null,equipe.cookie)).status,403)
    assert.equal((await req('/solicitacoes-correcao','GET',null,equipe.cookie)).status,400)
    assert.equal((await req('/solicitacoes-correcao','POST',{...corpoPedido,numero_corte:999},equipe.cookie)).status,404)
    assert.equal((await req('/solicitacoes-correcao','POST',{...corpoPedido,descricao:'x'},equipe.cookie)).status,400)
    const [pedidoA,pedidoB]=await Promise.all([req('/solicitacoes-correcao','POST',corpoPedido,equipe.cookie),req('/solicitacoes-correcao','POST',corpoPedido,equipe.cookie)])
    assert.equal(pedidoA.status,201);assert.equal(pedidoB.status,201);assert.equal(pedidoA.data.pedido.id,pedidoB.data.pedido.id)
    const pedidoCorrecao=pedidoA.data.pedido;assert.equal(pedidoCorrecao.acesso_login,'equipe');assert.equal(pedidoCorrecao.status,'PENDENTE')
    assert.deepEqual((await req('/solicitacoes-correcao/resumo','GET',null,equipe.cookie)).data,{pendentes:1,nao_vistas:0})
    assert.equal((await req(`/solicitacoes-correcao/${pedidoCorrecao.id}/visto`,'PUT',{versao:0},equipe.cookie)).status,409)
    assert.equal((await req('/solicitacoes-correcao','POST',{...corpoPedido,descricao:'Mudei o pedido sem trocar a chave.'},equipe.cookie)).status,409)
    assert.equal((await req('/admin/solicitacoes-correcao','GET',null,admin.cookie)).data.pendentes,1)
    assert.equal((await req('/solicitacoes-correcao?numero=1','GET',null,equipe.cookie)).data.pedidos.length,1)
    assert.equal((await req(`/admin/solicitacoes-correcao/${pedidoCorrecao.id}/atender`,'PUT',{versao:0,retorno:'Corrigido'},equipe.cookie)).status,403)
    assert.equal((await req(`/admin/solicitacoes-correcao/${pedidoCorrecao.id}/atender`,'PUT',{versao:0,retorno:'x'},admin.cookie)).status,400)
    const resultados=await Promise.all(['Conferido e corrigido.','Segunda resposta concorrente.'].map(retorno=>req(`/admin/solicitacoes-correcao/${pedidoCorrecao.id}/atender`,'PUT',{versao:0,retorno},admin.cookie)))
    assert.deepEqual(resultados.map(r=>r.status).sort(),[200,409])
    const atendido=(await req('/solicitacoes-correcao?numero=1','GET',null,equipe.cookie)).data.pedidos[0]
    assert.equal(atendido.status,'ATENDIDA');assert.equal(atendido.atendido_por,'admin');assert.ok(atendido.retorno)
    assert.equal((await req('/admin/solicitacoes-correcao','GET',null,admin.cookie)).data.pendentes,0)
    assert.equal((await req('/admin/solicitacoes-correcao?status=ATENDIDA','GET',null,admin.cookie)).data.pedidos.length,1)
    assert.deepEqual((await req('/solicitacoes-correcao/resumo','GET',null,equipe.cookie)).data,{pendentes:0,nao_vistas:1})
    const caixa=(await req('/solicitacoes-correcao/caixa?filtro=novas','GET',null,equipe.cookie)).data
    assert.equal(caixa.pedidos.length,1);assert.equal(caixa.pedidos[0].retorno,atendido.retorno)
    assert.equal((await req('/solicitacoes-correcao/caixa?filtro=invalido','GET',null,equipe.cookie)).status,400)
    assert.equal((await req(`/solicitacoes-correcao/${pedidoCorrecao.id}/visto`,'PUT',{versao:0},equipe.cookie)).status,409)
    const visto=await req(`/solicitacoes-correcao/${pedidoCorrecao.id}/visto`,'PUT',{versao:atendido.versao},equipe.cookie)
    assert.equal(visto.status,200);assert.ok(visto.data.pedido.visto_em)
    assert.equal((await req(`/solicitacoes-correcao/${pedidoCorrecao.id}/visto`,'PUT',{versao:atendido.versao},equipe.cookie)).data.pedido.visto_em,visto.data.pedido.visto_em)
    assert.deepEqual((await req('/solicitacoes-correcao/resumo','GET',null,equipe.cookie)).data,{pendentes:0,nao_vistas:0})
    assert.equal((await req('/solicitacoes-correcao/caixa?filtro=novas','GET',null,equipe.cookie)).data.pedidos.length,0)
    assert.equal((await req('/solicitacoes-correcao/caixa?filtro=historico','GET',null,equipe.cookie)).data.pedidos[0].retorno,atendido.retorno)
    await pool.query(`INSERT INTO solicitacoes_correcao(chave_envio,numero_corte,produto,solicitante,descricao,acesso_login)
      SELECT gen_random_uuid(),1,'FIXTURE','TESTE','Pedido de exemplo','equipe' FROM generate_series(1,21)`)
    const primeiraPagina=(await req('/solicitacoes-correcao/caixa?filtro=historico','GET',null,equipe.cookie)).data
    assert.equal(primeiraPagina.pedidos.length,20);assert.ok(primeiraPagina.proximo_cursor)
    const segundaPagina=(await req('/solicitacoes-correcao/caixa?filtro=historico&antes='+primeiraPagina.proximo_cursor,'GET',null,equipe.cookie)).data
    assert.equal(segundaPagina.pedidos.length,2);assert.equal(segundaPagina.proximo_cursor,null)
    assert.equal((await pool.query('SELECT produto FROM cortes WHERE numero=1')).rows[0].produto,'PRODUTO CORRIGIDO')
    // Os tokens não ficam abertos no banco e uma nova instância reconhece a sessão.
    assert.notEqual((await pool.query('SELECT token_hash FROM acesso_sessoes LIMIT 1')).rows[0].token_hash,equipe.cookie.split('=')[1])
    const authReiniciada=criarAutenticacao(pool,cred,'producao');assert.equal((await authReiniciada.consultar(equipe.cookie.split('=')[1])).login,'equipe')
    // A equipe ajusta os PIs em aberto; a confirmacao bloqueia novas alteracoes.
    await pool.query("INSERT INTO cortes(numero,produto,mesa) VALUES(1000,'PIS EM ABERTO','MESA 3')")
    await pool.query("INSERT INTO producao(numero_corte,data,turno,operador,hora_inicio,hora_fim,folha_inicio,folha_parou,status) VALUES(1000,CURRENT_DATE,'1 TURNO','OPERADOR TESTE','06:00','07:00',0,10,'FINALIZADO')")
    const piBase={numero_corte:1000,modelo:'MODELO PI',cor:'BRANCO',tecido:'CETIM',metragem_usada:10,sobra_metros:0,perda_metros:0,metros_faltantes:0,quantidade_pecas:20}
    const piEditar=await req('/itens-corte','POST',piBase,equipe.cookie);assert.equal(piEditar.status,201)
    const piId=piEditar.data.item.id
    assert.equal((await req(`/itens-corte/${piId}`,'PUT',{...piBase,cor:'BEGE',responsavel:'ADMIN FALSO',motivo:'Motivo falso'},equipe.cookie)).status,200)
    const logPi=(await pool.query("SELECT * FROM historico_admin WHERE acao='EDICAO_PI' AND registro_id=$1",[piId])).rows[0]
    assert.equal(logPi.acesso_login,'equipe');assert.equal(logPi.responsavel,'equipe');assert.equal(logPi.antes.cor,'BRANCO');assert.equal(logPi.depois.cor,'BEGE')
    const piExcluir=await req('/itens-corte','POST',piBase,equipe.cookie)
    assert.equal((await req(`/itens-corte/${piExcluir.data.item.id}`,'DELETE',{},equipe.cookie)).status,200)
    assert.equal((await pool.query("SELECT acesso_login FROM historico_admin WHERE acao='EXCLUSAO_PI' AND registro_id=$1",[piExcluir.data.item.id])).rows[0].acesso_login,'equipe')
    assert.equal((await req(`/itens-corte/${piId}`,'PUT',{...piBase,metragem_usada:-1},equipe.cookie)).status,400)
    assert.equal((await req('/cortes/1000/finalizar-itens','POST',{},equipe.cookie)).status,200)
    assert.equal((await req(`/itens-corte/${piId}`,'PUT',{...piBase,cor:'AZUL',numero_corte:2},equipe.cookie)).status,409)
    assert.equal((await req(`/itens-corte/${piId}`,'DELETE',{},equipe.cookie)).status,409)
    assert.equal((await req('/itens-corte','POST',piBase,equipe.cookie)).status,409)
    assert.equal((await pool.query('SELECT cor FROM itens_corte WHERE id=$1',[piId])).rows[0].cor,'BEGE')
    assert.equal((await pool.query("SELECT COUNT(*)::int n FROM historico_admin WHERE acao='EDICAO_PI' AND registro_id=$1",[piId])).rows[0].n,1)
    assert.equal((await req('/cortes/1000/reabrir-itens','POST',{responsavel:'ADMIN TESTE',motivo:'Reabrir para corrigir PI'},equipe.cookie)).status,403)
    assert.equal((await req('/cortes/1000/reabrir-itens','POST',{responsavel:'ADMIN TESTE',motivo:'Reabrir para corrigir PI'},admin.cookie)).status,200)
    assert.equal((await req(`/itens-corte/${piId}`,'PUT',piBase,equipe.cookie)).status,200)
    assert.equal((await req('/auth/sair','POST',null,equipe.cookie)).status,200);assert.equal((await req('/cortes','GET',null,equipe.cookie)).status,401)
    for(let i=0;i<5;i++)assert.equal((await req('/auth/entrar','POST',{login:'inexistente',senha:'incorreta'})).status,401)
    assert.equal((await req('/auth/entrar','POST',{login:'inexistente',senha:'incorreta'})).status,429)
    const novo=await login('equipe');await pool.query("UPDATE acesso_sessoes SET expira_em=NOW()-INTERVAL '1 second' WHERE login='equipe'")
    assert.equal((await req('/cortes','GET',null,novo.cookie)).status,401)
    const outraCred={...cred,admin:await criarHashSenha('Administrador alterado 2026!')}
    assert.equal(await criarAutenticacao(pool,outraCred,'producao').consultar(admin.cookie.split('=')[1]),null)
    // Instância de teste não aceita equipe, nem token da produção. Mesmo neste banco fixture,
    // o namespace impede reutilização; a configuração real também exige outro banco.
    const teste=criarAutenticacao(pool,cred,'teste');await teste.preparar();servidorTeste=await ouvir(criarAplicacao(teste))
    const baseTeste=`http://127.0.0.1:${servidorTeste.address().port}`
    assert.equal((await req('/auth/entrar','POST',{login:'equipe',senha:senhas.equipe},null,baseTeste,baseTeste)).status,401)
    assert.equal((await req('/cortes','GET',null,admin.cookie,baseTeste,baseTeste)).status,401)
    const t=await req('/auth/entrar','POST',{login:'teste',senha:senhas.teste},null,baseTeste,baseTeste)
    assert.equal(t.status,200);assert.match(t.cookie,/^corte_teste_sessao=/)
    assert.match((await req('/index.html','GET',null,t.cookie,baseTeste,baseTeste)).data,/data-ambiente="teste"/)
    // A equipe define a senha uma única vez e o banco conserva a ativação após reiniciar.
    const codigo='Codigo de ativacao equipe 2026!',novaSenha='654321'
    const configPrimeiro={...cred,equipe:{ativacao:await criarHashSenha(codigo)}}
    const primeiro=criarAutenticacao(pool,configPrimeiro,'producao');await primeiro.preparar()
    servidorPrimeiro=await ouvir(criarAplicacao(primeiro))
    const basePrimeiro=`http://127.0.0.1:${servidorPrimeiro.address().port}`
    const ativar=(body,origin=basePrimeiro)=>req('/auth/primeiro-acesso','POST',body,null,origin,basePrimeiro)
    const pedido={codigo,senha:novaSenha,confirmacao:novaSenha}
    assert.equal((await req('/auth/primeiro-acesso','GET',null,null,basePrimeiro,basePrimeiro)).data.pendente,true)
    assert.equal((await req('/auth/entrar','POST',{login:'equipe',senha:codigo},null,basePrimeiro,basePrimeiro)).status,401)
    assert.equal((await ativar(pedido,'https://outro.example')).status,403)
    assert.equal((await ativar({...pedido,codigo:'codigo errado'})).status,401)
    assert.equal((await ativar({...pedido,confirmacao:'diferente'})).status,400)
    assert.equal((await ativar({codigo,senha:codigo,confirmacao:codigo})).status,400)
    const corrida=await Promise.all([ativar(pedido),ativar(pedido)])
    assert.deepEqual(corrida.map(r=>r.status).sort(),[200,409])
    assert.equal((await req('/auth/primeiro-acesso','GET',null,null,basePrimeiro,basePrimeiro)).data.pendente,false)
    assert.equal((await primeiro.definirSenhaEquipe(codigo,'Outra senha que nao vale!', 'Outra senha que nao vale!','outro-ip')).status,409)
    const reiniciado=criarAutenticacao(pool,configPrimeiro,'producao');await reiniciado.preparar()
    assert.equal(await reiniciado.primeiroAcessoPendente(),false)
    assert.equal((await reiniciado.autenticar('equipe',novaSenha,'ip-equipe-novo')).status,200)
    assert.equal((await reiniciado.autenticar('equipe',codigo,'ip-equipe-novo')).status,401)
    const salvo=(await pool.query('SELECT senha_hash FROM acesso_equipe')).rows[0].senha_hash
    assert.match(salvo,/^scrypt\$/);assert.notEqual(salvo,novaSenha)
    assert.equal((await criarAutenticacao(pool,configPrimeiro,'teste').definirSenhaEquipe(codigo,novaSenha,novaSenha,'ip-teste')).status,401)
    const reset={...configPrimeiro,equipe:{ativacao:await criarHashSenha('Novo codigo para redefinir 2026!')}}
    const redefinido=criarAutenticacao(pool,reset,'producao');await redefinido.preparar()
    assert.equal(await redefinido.primeiroAcessoPendente(),true)
  } finally {
    for(const s of [servidor,servidorTeste,servidorPrimeiro])if(s){s.closeAllConnections();await new Promise(r=>s.close(r))}
    if(pool)await pool.end()
    if(criado)await executar('docker',['rm','--force',nome])
  }
})
