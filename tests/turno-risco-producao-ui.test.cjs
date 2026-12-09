const {test,beforeEach}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
let modulo,campos,pedidos,registros,falhar,aguardar,seq=0
beforeEach(async()=>{
 campos={};pedidos=[];registros=[];falhar=false;aguardar=null
 const valores={numeroCorte:'990',data:'2026-12-08',turno:'1 TURNO',operador:'ANA',horaInicio:'06:00',horaFim:'10:00',folhaInicio:'0',folhaParouInput:'0',statusProducao:'EM PRODUÇÃO',riscoPronto:'NAO'}
 for(const id of [...Object.keys(valores),'operadorOutro','salvarProducao','secaoProducao','folhaParou'])campos[id]={value:valores[id]??'',textContent:'',dataset:{},style:{},focus(){},closest(){return {classList:{remove(){},add(){}}}}}
 campos.secaoProducao.dataset.atividade='RISCO'
 globalThis.document={getElementById:id=>campos[id]}
 globalThis.__turnoRisco={apiPost:async(...args)=>{pedidos.push(args);if(aguardar)await aguardar;if(falhar)throw Error('Falha de rede');return {trabalho:{id:2}}},
 registrarProducaoConferida:async p=>{registros.push(p);return {id:50}},descreverProducao(){},dadosTrabalho:()=>({trabalho_id:1,trabalho_versao:2,producao_base_id:''}),
 limparTrabalho(){},atualizarTrabalhos:async()=>{},validarFolhas:()=>null,marcarErroCampo(){},limparErroCampo(){},salvarRascunhoGrupo(){},limparRascunhoGrupo(){},versaoRascunho(){},atualizarBaseProducaoRascunho(){},
 mostrarToast(){},definirCarregamento(b,ativo,texto,carregando){b.disabled=ativo;b.textContent=ativo?carregando:texto},renderizarStatus(){},desabilitarProducao(){},carregarHistorico:async()=>{},carregarCortesEmAndamento:async()=>{}}
 const code=fs.readFileSync('src/public/js/pages/index/producao.js','utf8').replace(/^import[\s\S]*?from "[^"]+"\r?\n/gm,'')
 modulo=await import(`data:text/javascript;base64,${Buffer.from(`const {${Object.keys(__turnoRisco)}}=globalThis.__turnoRisco;\n`+code).toString('base64')}#${++seq}`)
})
test('risco incompleto salva uma produção com folhas mantidas e não inicia corte',async()=>{
 await modulo.salvarProducao();assert.equal(pedidos.length,0);assert.equal(registros.length,1)
 assert.equal(registros[0].hora_fim,'10:00');assert.equal(registros[0].folha_inicio,0);assert.equal(registros[0].folha_parou,0)
 assert.equal(registros[0].status,'EM PRODUÇÃO');assert.equal(registros[0].trabalho_id,1)
})
test('risco pronto salva a transição no horário final em uma única operação',async()=>{
 campos.riscoPronto.value='SIM';await modulo.salvarProducao()
 assert.equal(registros.length,0);assert.deepEqual(pedidos,[['/cortes/990/trabalhos/1/comecar-corte',{versao:2,data:'2026-12-08',hora_inicio:'10:00'}]])
})
test('falha ao concluir risco mantém término e escolha para tentar novamente',async()=>{
 campos.riscoPronto.value='SIM';falhar=true;const erro=console.error;console.error=()=>{}
 try{await modulo.salvarProducao()}finally{console.error=erro}
 assert.equal(campos.horaFim.value,'10:00');assert.equal(campos.riscoPronto.value,'SIM');assert.equal(registros.length,0)
})

test('campos de produção ocultos vazios não bloqueiam o turno de risco',async()=>{
 campos.statusProducao.value='';campos.folhaParouInput.value='';campos.riscoPronto.value='SIM'
 await modulo.salvarProducao()
 assert.equal(pedidos.length,1);assert.equal(pedidos[0][0],'/cortes/990/trabalhos/1/comecar-corte')
})

test('risco incompleto deriva folhas e situação sem depender dos controles ocultos',async()=>{
 campos.statusProducao.value='';campos.folhaParouInput.value=''
 await modulo.salvarProducao()
 assert.equal(registros.length,1);assert.equal(registros[0].folha_parou,0);assert.equal(registros[0].status,'EM PRODUÇÃO')
})

test('produção de corte continua exigindo folha final e situação',async()=>{
 campos.secaoProducao.dataset.atividade='CORTE';campos.statusProducao.value='';campos.folhaParouInput.value=''
 await modulo.salvarProducao();assert.equal(registros.length,0);assert.equal(pedidos.length,0)
})

test('retorno de salvamento é imediato e cliques repetidos não geram outra gravação',async()=>{
 let liberar;aguardar=new Promise(r=>liberar=r);campos.riscoPronto.value='SIM'
 const envio=modulo.salvarProducao()
 assert.equal(campos.salvarProducao.disabled,true);assert.equal(campos.salvarProducao.textContent,'Salvando turno...')
 await modulo.salvarProducao();assert.equal(pedidos.length,1)
 liberar();await envio;assert.equal(campos.salvarProducao.disabled,false)
})
