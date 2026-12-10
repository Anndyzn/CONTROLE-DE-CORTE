const {test,beforeEach}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
let modulo,els,post,get,envios,justificativas,seq=0
const ids=['modeloItem','corItem','corOutra','tecidoItem','tecidoOutro','metragemItem','sobraItem','perdaItem','metrosFaltantesItem','quantidadeItem']
beforeEach(async()=>{
 els={};envios=[];justificativas=0
 for(const id of [...ids,'numeroCorte','itemEditandoId','salvarItemCorte','salvarOutroItemCorte','finalizarItensCorte','formItensCorte','listaItensCorte'])els[id]={value:'',disabled:false,style:{},focus(){this.focado=true}}
 Object.entries({numeroCorte:'946',modeloItem:'EDREDON',corItem:'BRANCO',tecidoItem:'OUTRA',tecidoOutro:'CETIM',metragemItem:'200',sobraItem:'2',perdaItem:'1',metrosFaltantesItem:'0',quantidadeItem:'100'}).forEach(([id,v])=>els[id].value=v)
 globalThis.document={getElementById:id=>els[id]}
 post=async()=>({id:123})
 get=async u=>u.endsWith('finalizacao-itens')?{itens_finalizados:0}:[]
 globalThis.__piDeps={apiGet:(...a)=>get(...a),apiPost:(u,b)=>{envios.push({u,b});return post()},apiPut(u,b){envios.push({u,b,metodo:'PUT'})},apiDelete(u,b){envios.push({u,b,metodo:'DELETE'})},mostrarToast(){},validarValoresItem:()=>null,solicitarJustificativa:async()=>{justificativas++;return {}},confirmarAcao:async()=>true,atualizarVinculosPIs(){},definirBaseItemRascunho(){},limparRascunhoGrupo(){},versaoRascunho(){},maiusculo:v=>v,formatarNumero:v=>v,formatarQuantidade:v=>v,desabilitarItens(){},limparErroCampo(){},marcarErroCampo(){},validarObrigatoriosCampos(){},marcarErrosNumericos(){},limparCamposItens(){for(const id of ids)els[id].value='';els.corOutra.style.display='none';els.tecidoOutro.style.display='none'}}
 const codigo=fs.readFileSync('src/public/js/pages/index/itens.js','utf8').replace(/^import[\s\S]*?from "[^"]+"\r?\n/gm,'')
 const nomes=Object.keys(globalThis.__piDeps).join(',')
 globalThis.__piDeps.carregarPisPendentes=()=>{}
 modulo=await import(`data:text/javascript;base64,${Buffer.from(`const {${nomes},carregarPisPendentes}=globalThis.__piDeps;\n`+codigo).toString('base64')}#${++seq}`)
})
test('salva e prepara outro PI mantendo somente modelo e tecido, inclusive Outro',async()=>{
 await modulo.salvarItemCorte({continuar:true})
 assert.equal(envios.length,1);assert.equal(envios[0].b.cor,'BRANCO');assert.equal(envios[0].b.tecido,'CETIM')
 assert.equal(els.modeloItem.value,'EDREDON');assert.equal(els.tecidoItem.value,'OUTRA');assert.equal(els.tecidoOutro.value,'CETIM')
 for(const id of ['corItem','corOutra','metragemItem','sobraItem','perdaItem','metrosFaltantesItem','quantidadeItem'])assert.equal(els[id].value,'',id)
 assert.equal(els.corItem.focado,true);assert.equal(els.salvarOutroItemCorte.disabled,false)
})
test('clique duplo não duplica envio; falha mantém os valores para tentar novamente',async()=>{
 let rejeitar;post=()=>new Promise((_,r)=>rejeitar=r)
 const salvando=modulo.salvarItemCorte({continuar:true})
 await modulo.salvarItemCorte({continuar:true});assert.equal(envios.length,1);assert.equal(els.salvarOutroItemCorte.disabled,true)
 rejeitar(Error('Falha de teste'));await salvando
 assert.equal(els.corItem.value,'BRANCO');assert.equal(els.quantidadeItem.value,'100');assert.equal(els.salvarOutroItemCorte.disabled,false)
})
test('campos alterados durante envio e campos de outro corte não são limpos',async()=>{
 let resolver;post=()=>new Promise(r=>resolver=r)
 const salvando=modulo.salvarItemCorte({continuar:true})
 els.corItem.value='BEGE';resolver({id:123});await salvando
 assert.equal(els.corItem.value,'BEGE');assert.equal(els.quantidadeItem.value,'100')
})

test('equipe salva edicao de PI sem formulario de justificativa do admin',async()=>{
 document.documentElement={dataset:{perfil:'equipe'}};els.itemEditandoId.value='123'
 await modulo.salvarItemCorte()
 assert.equal(justificativas,0);assert.equal(envios[0].metodo,'PUT');assert.equal(envios[0].u,'/itens-corte/123')
 assert.equal(envios[0].b.cor,'BRANCO');assert.equal(envios[0].b.quantidade_pecas,100)
})

test('admin continua informando justificativa ao editar',async()=>{
 document.documentElement={dataset:{perfil:'admin'}};els.itemEditandoId.value='123'
 await modulo.salvarItemCorte();assert.equal(justificativas,1);assert.equal(envios[0].metodo,'PUT')
})

test('equipe pode editar e excluir itens abertos; confirmados mostram bloqueio',async()=>{
 document.documentElement={dataset:{perfil:'equipe'}}
 const item={id:123,modelo:'EDREDON',cor:'COR ESPECIAL',tecido:'TECIDO NOVO',metragem_usada:12,sobra_metros:0,perda_metros:0,metros_faltantes:0,quantidade_pecas:20}
 let finalizado=0;const linhas=[]
 els.listaItensCorte.appendChild=linha=>linhas.push(linha)
 document.createElement=()=>{
   const editar={addEventListener(n,f){this[n]=f}},excluir={addEventListener(n,f){this[n]=f}}
   return {cells:Array.from({length:9},()=>({})),innerHTML:'',querySelector(s){return s==='.btn-editar-item'?editar:excluir}}
 }
 els.modoPiIndividual={click(){this.aberto=true}};els.corItem.options=[{value:'BRANCO'},{value:'OUTRA'}];els.tecidoItem.options=[{value:'CETIM'},{value:'OUTRA'}]
 get=async u=>u.endsWith('finalizacao-itens')?{itens_finalizados:finalizado}:[item]
 await modulo.carregarItensCorte('946')
 const linha=linhas.at(-1);assert.match(linha.innerHTML,/btn-editar-item/)
 linha.querySelector('.btn-editar-item').click()
 assert.equal(els.corItem.value,'OUTRA');assert.equal(els.corOutra.value,'COR ESPECIAL');assert.equal(els.corOutra.style.display,'block')
 assert.equal(els.tecidoItem.value,'OUTRA');assert.equal(els.tecidoOutro.value,'TECIDO NOVO')
 await linha.querySelector('.btn-excluir-item').click()
 assert.equal(envios[0].metodo,'DELETE');assert.equal(justificativas,0)
 finalizado=1;await modulo.carregarItensCorte('946')
 assert.match(linhas.at(-1).innerHTML,/Bloqueado/);assert.doesNotMatch(linhas.at(-1).innerHTML,/btn-editar-item|btn-excluir-item/)
})
