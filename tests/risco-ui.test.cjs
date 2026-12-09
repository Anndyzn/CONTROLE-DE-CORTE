const {test,beforeEach}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
let modulo,campos,seq=0
function elemento(tag='div'){
 const e={tag,children:[],value:'',textContent:'',hidden:false,dataset:{},options:[],
 append(...c){this.children.push(...c);if(this.tag==='select')this.options.push(...c)},
 closest(){return {before(){}}},querySelector(s){return s==='.producao-grid'?campos.grid:null}}
 Object.defineProperty(e,'id',{set(v){this._id=v;campos[v]=this},get(){return this._id}})
 return e
}
beforeEach(async()=>{
 campos={};for(const id of ['assumirOperador','painelTrabalhos','folhaParouInput','statusProducao','secaoProducao','salvarProducao','grid'])campos[id]=elemento()
 campos.statusProducao.options=[{value:'EM PRODUÇÃO'},{value:'FINALIZADO'}]
 globalThis.document={getElementById:id=>campos[id],createElement:elemento}
 const codigo=fs.readFileSync('src/public/js/pages/index/risco-ui.js','utf8')
 modulo=await import(`data:text/javascript;base64,${Buffer.from(codigo).toString('base64')}#${++seq}`)
 modulo.inicializarRiscoUI()
})

test('turno de risco tem término e escolha de continuar ou concluir, sem ações paralelas',()=>{
 modulo.atualizarEtapaTrabalho({id:1,atividade:'RISCO',folha_inicio:0},true)
 assert.deepEqual(campos.riscoPronto.options.map(o=>o.value),['NAO','SIM'])
 assert.equal(campos.riscoPronto.value,'NAO');assert.equal(campos.grid.children[0].hidden,false)
 assert.equal(campos.folhaParouInput.value,'0');assert.equal(campos.folhaParouInput.readOnly,true)
 assert.equal(campos.statusProducao.value,'EM PRODUÇÃO');assert.equal(campos.statusProducao.options[1].disabled,true)
 assert.equal(campos.salvarProducao.textContent,'Salvar turno de risco')
 assert.equal(campos.painelTrabalhos.children.some(e=>e.tag==='button'),false)
})

test('escolha pertence ao turno; retomar o corte remove campos de risco',()=>{
 modulo.atualizarEtapaTrabalho({id:1,atividade:'RISCO'},true);campos.riscoPronto.value='SIM'
 modulo.atualizarEtapaTrabalho({id:1,atividade:'RISCO'},true);assert.equal(campos.riscoPronto.value,'SIM')
 modulo.atualizarEtapaTrabalho({id:2,atividade:'RISCO'},true);assert.equal(campos.riscoPronto.value,'NAO')
 modulo.atualizarEtapaTrabalho({id:3,atividade:'CORTE'},true)
 assert.equal(campos.grid.children[0].hidden,true);assert.equal(campos.folhaParouInput.readOnly,false)
 assert.equal(campos.statusProducao.options[1].disabled,false);assert.equal(campos.secaoProducao.dataset.atividade,'CORTE')
})
