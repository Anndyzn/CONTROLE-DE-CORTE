const {test,beforeEach}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
let abrir,campos,buscas,rascunhos,confirmou,seq=0
beforeEach(async()=>{
  campos={numeroCorteSelecionado:{textContent:'990'},secaoProducao:{scrollIntoView(){this.rolou=true}},horaFim:{value:''},modeloItem:{value:''}}
  buscas=[];rascunhos=[];confirmou=true
  globalThis.document={getElementById:id=>campos[id]}
  globalThis.__avisoNavegacao={confirmarAcao:async()=>confirmou,salvarRascunhoGrupo:g=>rascunhos.push(g)}
  const codigo=fs.readFileSync('src/public/js/pages/index/navegacao-aviso.js','utf8').replace(/^import[^\n]*\n/gm,'')
  const modulo=await import(`data:text/javascript;base64,${Buffer.from('const {confirmarAcao,salvarRascunhoGrupo}=globalThis.__avisoNavegacao;\n'+codigo).toString('base64')}#${++seq}`)
  abrir=n=>modulo.abrirCortePeloAviso(n,async n=>buscas.push(n))
})
test('mesmo corte somente rola a tela e preserva campos sem recarregar',async()=>{
  campos.horaFim.value='15:45';await abrir('990')
  assert.equal(campos.secaoProducao.rolou,true);assert.deepEqual(buscas,[]);assert.equal(campos.horaFim.value,'15:45')
})
test('cancelar a troca mantém os campos e não abre outro corte',async()=>{
  campos.horaFim.value='15:45';confirmou=false;await abrir('991')
  assert.deepEqual(buscas,[]);assert.deepEqual(rascunhos,[]);assert.equal(campos.horaFim.value,'15:45')
})
test('troca confirmada salva os rascunhos em preenchimento antes de abrir',async()=>{
  campos.horaFim.value='15:45';campos.modeloItem.value='VESTIDO';await abrir('991')
  assert.deepEqual(rascunhos,['producao','item']);assert.deepEqual(buscas,['991'])
})
