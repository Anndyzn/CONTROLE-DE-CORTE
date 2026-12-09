const {test}=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs')
const {Pool}=require('pg'),{executar}=require('../scripts/backup-lib.cjs')

test('risco: turno sem folhas, transição atômica, reenvio e tempos separados em banco descartável',{timeout:120000},async()=>{
  const nome='corte-risco-fixture-'+crypto.randomBytes(8).toString('hex'),senha=crypto.randomBytes(32).toString('hex')
  let criado=false,pool,servidor
  try{
    await executar('docker',['run','--detach','--rm','--name',nome,'--publish','127.0.0.1::5432','--tmpfs','/var/lib/postgresql/data:rw,nosuid,nodev,size=268435456','--env','POSTGRES_PASSWORD','--env','POSTGRES_USER=risco_fixture','--env','POSTGRES_DB=risco_fixture','postgres:17'],{env:{POSTGRES_PASSWORD:senha}});criado=true
    for(let i=0;;i++){try{await executar('docker',['exec',nome,'pg_isready','-h','127.0.0.1','-U','risco_fixture','-d','risco_fixture']);break}catch{if(i>40)throw Error('Postgres indisponível');await new Promise(r=>setTimeout(r,500))}}
    const porta=Number((await executar('docker',['port',nome,'5432/tcp'])).trim().split(':').pop())
    pool=new Pool({host:'127.0.0.1',port:porta,user:'risco_fixture',password:senha,database:'risco_fixture',ssl:false})
    require.cache[require.resolve('../dist/database-pg')]={exports:{__esModule:true,default:pool}}
    await pool.query(fs.readFileSync('scripts/schema-teste.sql','utf8'))
    await pool.query("INSERT INTO cortes(numero,produto,mesa) VALUES(100,'CONJUNTO TESTE','MESA 1'),(101,'RISCO TURNO','MESA 2'),(102,'LEGADO','MESA 3')")
    await pool.query("INSERT INTO producao(data,numero_corte,turno,operador,folha_inicio,folha_parou,status) VALUES('2026-01-01',102,'1 TURNO','LEGADO',0,2,'EM PRODUÇÃO')")
    const {prepararTrabalhosCorte}=require('../dist/services/trabalho-corte')
    await prepararTrabalhosCorte();await prepararTrabalhosCorte()
    await require('../dist/services/historico-admin').prepararHistoricoAdmin()
    assert.equal((await pool.query('SELECT atividade FROM producao WHERE numero_corte=102')).rows[0].atividade,'CORTE')
    const app=require('../dist/app').criarAplicacao({ambiente:'teste',consultar:async token=>token?{perfil:token==='admin'?'admin':'equipe',login:token}:null})
    servidor=await new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s))});const url=`http://127.0.0.1:${servidor.address().port}`
    const req=async(p,method='GET',body,conta='equipe')=>{const r=await fetch(url+p,{method,headers:{'Content-Type':'application/json',Origin:url,Cookie:`corte_teste_sessao=${conta}`},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()}}
    const dia=(await pool.query("SELECT TO_CHAR((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date-1,'YYYY-MM-DD') AS dia")).rows[0].dia
    const inicio={operador:'ANA',turno:'1 TURNO',atividade:'RISCO',inicio_real:{data:dia,hora_inicio:'06:00'}}
    assert.equal((await req('/cortes/100/trabalhos')).data.atividade_atual,null)
    assert.equal((await req('/cortes/100/trabalhos','POST',{...inicio,atividade:'ERRADA'})).status,400)
    const risco=await req('/cortes/100/trabalhos','POST',inicio);assert.equal(risco.status,201);const t=risco.data.trabalho;assert.equal(t.atividade,'RISCO')
    const dados={numero_corte:100,data:dia,turno:t.turno,operador:t.operador,hora_inicio:'06:00',hora_fim:'08:00',folha_inicio:0,folha_parou:0,status:'EM PRODUÇÃO',trabalho_id:t.id,trabalho_versao:t.versao,producao_base_id:''}
    assert.equal((await req('/producao','POST',{...dados,folha_parou:10,atividade:'CORTE'})).status,400)
    const semVinculo={...dados,folha_parou:10};delete semVinculo.trabalho_id;assert.equal((await req('/producao','POST',semVinculo)).status,412)
    assert.equal((await req('/producao','POST',{...dados,status:'FINALIZADO'})).status,400)
    assert.equal((await req(`/cortes/100/trabalhos/${t.id}/comecar-corte`,'POST',{versao:0,data:dia,hora_inicio:'05:00'})).status,400)
    assert.equal((await req(`/cortes/101/trabalhos/${t.id}/comecar-corte`,'POST',{versao:0,data:dia,hora_inicio:'08:00'})).status,404)
    const hoje=(await pool.query("SELECT TO_CHAR((CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date,'YYYY-MM-DD') AS dia")).rows[0].dia
    assert.equal((await req(`/cortes/100/trabalhos/${t.id}/comecar-corte`,'POST',{versao:0,data:hoje,hora_inicio:'00:00'})).status,400)
    const transicao={versao:t.versao,data:dia,hora_inicio:'08:00'}
    const corrida=await Promise.all([req(`/cortes/100/trabalhos/${t.id}/comecar-corte`,'POST',transicao),req(`/cortes/100/trabalhos/${t.id}/comecar-corte`,'POST',transicao)])
    assert.deepEqual(corrida.map(r=>r.status),[200,200]);assert.deepEqual(corrida.map(r=>r.data.novo).sort(),[false,true])
    const cortando=corrida[0].data.trabalho;assert.equal(cortando.id,corrida[1].data.trabalho.id);assert.equal(cortando.atividade,'CORTE');assert.equal(cortando.operador,'ANA');assert.equal(cortando.hora_inicio,'08:00')
    const atividades=(await req('/producao/100')).data;assert.equal(atividades.length,1);assert.equal(atividades[0].atividade,'RISCO');assert.equal(atividades[0].folha_parou,0);assert.equal(atividades[0].status_atividade,'RISCO FINALIZADO')
    assert.equal((await req('/cortes/100/trabalhos')).data.trabalhos.length,1)
    const corte=(await req('/cortes/100/trabalhos')).data.trabalhos[0]
    const salvo=await req('/producao','POST',{...dados,trabalho_id:corte.id,trabalho_versao:corte.versao,producao_base_id:corte.producao_base_id,hora_inicio:'08:00',hora_fim:'15:00',folha_parou:25})
    assert.equal(salvo.status,201);assert.deepEqual((await req('/producao/100')).data.map(p=>p.atividade),['RISCO','CORTE'])
    assert.deepEqual((await req('/producao/100')).data.map(p=>p.status_atividade),['RISCO FINALIZADO','EM PRODUÇÃO'])
    assert.equal((await req('/cortes/100/trabalhos')).data.atividade_atual,'CORTE')
    const retomado=await req('/cortes/100/trabalhos','POST',{...inicio,operador:'BIA',inicio_real:{data:dia,hora_inicio:'15:00'}})
    assert.equal(retomado.status,201);assert.equal(retomado.data.trabalho.atividade,'CORTE','não reabre risco após começar corte, mesmo com cliente antigo')
    const riscoProd=atividades[0],justificativa={responsavel:'ADMIN TESTE',motivo:'Conferência do risco'}
    assert.equal((await req(`/producao/${riscoProd.id}`,'PUT',{...dados,...justificativa,status:'FINALIZADO'},'admin')).status,400)
    assert.equal((await req(`/producao/${riscoProd.id}`,'PUT',{...dados,...justificativa,folha_parou:3},'admin')).status,400)
    const soRisco=await req('/cortes/101/trabalhos','POST',inicio);assert.equal(soRisco.status,201)
    const r=soRisco.data.trabalho
    const fimRisco={...dados,numero_corte:101,trabalho_id:r.id,trabalho_versao:r.versao,folha_parou:0}
    const concluido=await req('/producao','POST',fimRisco);assert.equal(concluido.status,201)
    assert.equal((await req('/producao/101')).data[0].atividade,'RISCO')
    assert.equal((await req('/cortes/101/trabalhos')).data.trabalhos.length,0)
    assert.equal((await req('/producao','POST',fimRisco)).status,412)
    assert.equal((await req('/cortes/101/trabalhos')).data.atividade_atual,'RISCO')
    const proximo=await req('/cortes/101/trabalhos','POST',{...inicio,atividade:'CORTE',operador:'BIA',inicio_real:{data:dia,hora_inicio:'08:00'}});assert.equal(proximo.status,201);assert.equal(proximo.data.trabalho.atividade,'RISCO')
    const leg=(await req('/cortes/102/trabalhos','POST',{operador:'LEGADO',turno:'2 TURNO'})).data.trabalho;assert.equal(leg.atividade,'CORTE')
    const painel=(await req('/cortes-em-andamento')).data;assert.equal(painel.find(c=>c.numero===101).trabalhos_pendentes_anteriores[0].atividade,'RISCO')
    const turno2=(await req('/cortes/101/trabalhos')).data.trabalhos[0]
    const salvo2=await req('/producao','POST',{...fimRisco,operador:turno2.operador,trabalho_id:turno2.id,trabalho_versao:turno2.versao,producao_base_id:turno2.producao_base_id,hora_inicio:'08:00',hora_fim:'10:00'})
    assert.equal(salvo2.status,201)
    const linhasRisco=(await req('/producao/101')).data
    assert.equal(linhasRisco.length,2);assert.deepEqual(linhasRisco.map(p=>p.atividade),['RISCO','RISCO'])
    assert.deepEqual(linhasRisco.map(p=>p.status_atividade),['RISCO EM ANDAMENTO','RISCO EM ANDAMENTO'])
    assert.deepEqual(linhasRisco.map(p=>p.hora_inicio.slice(0,5)),['06:00','08:00'])
    assert.equal(linhasRisco.every(p=>p.folha_parou===0&&p.status==='EM PRODUÇÃO'),true)
    const turno3=(await req('/cortes/101/trabalhos','POST',{...inicio,operador:'JOAO',inicio_real:{data:dia,hora_inicio:'10:00'}})).data.trabalho
    assert.equal(turno3.atividade,'RISCO')
    assert.equal((await req(`/cortes/101/trabalhos/${turno3.id}/comecar-corte`,'POST',{versao:turno3.versao,data:dia,hora_inicio:'12:00'})).status,200)
    assert.equal((await req('/producao/101')).data.length,3)
    assert.deepEqual((await req('/producao/101')).data.map(p=>p.status_atividade),['RISCO EM ANDAMENTO','RISCO EM ANDAMENTO','RISCO FINALIZADO'])
    const pagina=(await req('/producao/101?limite=1')).data
    assert.equal(pagina.registros.length,1);assert.equal(pagina.registros[0].status_atividade,'RISCO FINALIZADO');assert.ok(pagina.proximo_cursor)
    const anteriores=(await req(`/producao/101?limite=2&antes=${pagina.proximo_cursor}`)).data
    assert.equal(anteriores.registros.length,2);assert.equal(anteriores.proximo_cursor,null)
    assert.equal(anteriores.registros.every(p=>p.id<pagina.proximo_cursor&&p.numero_corte===101),true)
    assert.equal((await req('/producao/101?limite=0')).status,400)
    assert.equal((await req('/cortes/101/trabalhos')).data.trabalhos[0].atividade,'CORTE')
  }finally{
    if(servidor){servidor.closeAllConnections();await new Promise(r=>servidor.close(r))}
    if(pool)await pool.end();if(criado)await executar('docker',['rm','--force',nome])
  }
})
