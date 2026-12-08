const {test,beforeEach}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
let modulo,campos,atualizou,pedido,seq=0
function elemento(tag='div'){
 const e={tag,children:[],events:{},value:'',textContent:'',hidden:false,disabled:false,dataset:{},options:[],
 append(...c){this.children.push(...c);if(this.tag==='select')this.options.push(...c)},prepend(...c){this.children.unshift(...c)},
 before(){},closest(){return {before(){}}},setAttribute(){},addEventListener(n,f){this.events[n]=f},reportValidity(){return true},
 showModal(){this.open=true},close(){this.open=false;this.onclose?.()},}
 Object.defineProperty(e,'id',{set(v){this._id=v;campos[v]=this},get(){return this._id}})
 Object.defineProperty(e,'innerHTML',{set(v){for(const m of v.matchAll(/<([a-z]+)[^>]*id="([^"]+)"/g)){const n=elemento(m[1]);n.id=m[2]}}})
 return e
}
beforeEach(async()=>{
 campos={};for(const id of ['assumirOperador','painelTrabalhos','folhaParouInput','statusProducao','secaoProducao','salvarProducao'])campos[id]=elemento()
 campos.statusProducao.options=[{value:'EM PRODUÇÃO'},{value:'FINALIZADO'}];atualizou=[];pedido=null
 globalThis.document={getElementById:id=>campos[id],createElement:elemento,body:elemento(),querySelector:()=>null}
 globalThis.__riscoDeps={apiGet:async()=>({trabalhos:[{id:1,numero_corte:990,mesa:'MESA 1',operador:'ANA',atividade:'RISCO',data:'2026-12-01',hora_inicio:'06:00',versao:2}]}),apiPost:async(...a)=>{pedido=a},mostrarToast(){},confirmarAcao:async()=>true,inicializarControleMesas(){}}
 const codigo=fs.readFileSync('src/public/js/pages/index/risco-ui.js','utf8').replace(/^import[^\n]*\n/gm,'')
 modulo=await import(`data:text/javascript;base64,${Buffer.from('const {apiGet,apiPost,mostrarToast,confirmarAcao,inicializarControleMesas}=globalThis.__riscoDeps;\n'+codigo).toString('base64')}#${++seq}`)
 modulo.inicializarRiscoUI({aoIniciar:async n=>atualizou.push(n)})
})
test('ao assumir permite escolher risco; conclusão mantém folha inicial e corte aberto',()=>{
 assert.deepEqual(campos.assumirAtividade.options.map(o=>o.value),['CORTE','RISCO'])
 modulo.atualizarEtapaTrabalho({atividade:'RISCO',folha_inicio:0},true)
 assert.equal(campos.folhaParouInput.value,'0');assert.equal(campos.folhaParouInput.readOnly,true)
 assert.equal(campos.statusProducao.value,'EM PRODUÇÃO');assert.equal(campos.statusProducao.options[1].disabled,true)
 assert.equal(campos.salvarProducao.textContent,'Concluir turno de risco');assert.equal(campos.secaoProducao.dataset.atividade,'RISCO')
 modulo.atualizarEtapaTrabalho({atividade:'CORTE'},true)
 assert.equal(campos.folhaParouInput.readOnly,false);assert.equal(campos.statusProducao.options[1].disabled,false)
})
test('começar corte confirma data e hora reais com a versão do risco e atualiza a tela',async()=>{
 modulo.atualizarEtapaTrabalho({numero_corte:990,atividade:'RISCO'})
 const botao=campos.painelTrabalhos.children.find(e=>e.tag==='button'),acao=botao.events.click()
 await new Promise(setImmediate)
 campos.riscoCorteData.value='2026-12-01';campos.riscoCorteHora.value='08:00'
 await campos.formComecarCorte.onsubmit({preventDefault(){}});await acao
 assert.equal(pedido[0],'/cortes/990/trabalhos/1/comecar-corte');assert.deepEqual(pedido[1],{versao:2,data:'2026-12-01',hora_inicio:'08:00'});assert.deepEqual(atualizou,['990'])
})
