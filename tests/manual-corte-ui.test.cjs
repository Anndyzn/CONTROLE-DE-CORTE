const {test,beforeEach}=require('node:test')
const assert=require('node:assert/strict'),fs=require('node:fs')
let el,modulo,consultar,renderizados,observador,seq=0
function elemento(){return {textContent:'',value:'',hidden:false,disabled:false,children:[],eventos:{},open:false,
  addEventListener(n,f){this.eventos[n]=f},append(e){this.children.push(e);if(!this.value)this.value=String(e.value)},replaceChildren(){this.children=[];this.value=''},showModal(){this.open=true},close(){this.open=false;this.eventos.close?.()}}}
beforeEach(async()=>{
  el=Object.fromEntries(['manualDoCorte','produto','estadoManualCorte','conteudoManualCorte','imprimirManualCorte','verManualCorte','tituloManualCorte','variacaoManualCorte','variacaoManualCorteLinha','gerenciarManualCorte','fecharManualCorte','corteSelecionado','horaFim','folhaParouInput'].map(id=>[id,elemento()]))
  el.produto.textContent='EDREDON LISO INFERIOR';el.horaFim.value='17:30';el.folhaParouInput.value='50';renderizados=[]
  consultar=async url=>url.includes('?produto=')?{manuais:[{id:1,variacao:'CASAL'},{id:2,variacao:'QUEEN'}]}:{manual:{id:Number(url.split('/').at(-1))}}
  globalThis.document={getElementById:id=>el[id],createElement:elemento}
  globalThis.MutationObserver=class{constructor(f){observador=f}observe(){}}
  globalThis.__manualDeps={apiGet:(...a)=>consultar(...a),renderizarFichaManual:(r,m)=>renderizados.push(m.id),imprimirFichaManual:()=>true}
  const source=fs.readFileSync('src/public/js/pages/index/manual-corte.js','utf8').replace(/^import[^\n]*\n/gm,'')
  modulo=await import(`data:text/javascript;base64,${Buffer.from('const {apiGet,renderizarFichaManual,imprimirFichaManual}=globalThis.__manualDeps;\n'+source).toString('base64')}#${++seq}`)
  modulo.inicializarManualCorte()
})
test('manual do corte permite escolher variação sem alterar os campos da produção',async()=>{
  await el.verManualCorte.eventos.click()
  assert.equal(el.manualDoCorte.open,true);assert.equal(el.variacaoManualCorteLinha.hidden,false);assert.deepEqual(renderizados,[1])
  el.variacaoManualCorte.value='2';await el.variacaoManualCorte.eventos.change()
  assert.deepEqual(renderizados,[1,2]);assert.equal(el.horaFim.value,'17:30');assert.equal(el.folhaParouInput.value,'50')
  assert.match(el.gerenciarManualCorte.href,/produto=EDREDON%20LISO%20INFERIOR/)
})
test('manual não cadastrado oferece o gerenciamento sem renderizar ficha de outro produto',async()=>{
  consultar=async()=>({manuais:[]});await el.verManualCorte.eventos.click()
  assert.match(el.estadoManualCorte.textContent,/ainda não tem manual/);assert.equal(el.imprimirManualCorte.disabled,true);assert.deepEqual(renderizados,[])
})
test('trocar de corte invalida uma ficha que ainda estava carregando',async()=>{
  let resolver;consultar=()=>new Promise(r=>{resolver=r})
  const abrindo=el.verManualCorte.eventos.click();el.produto.textContent='MANTA';observador();assert.equal(el.manualDoCorte.open,false)
  resolver({manuais:[{id:3}]});await abrindo;assert.deepEqual(renderizados,[])
})
test('resposta de variação anterior não substitui a escolha mais recente',async()=>{
  await el.verManualCorte.eventos.click();renderizados=[]
  const pendentes=[];consultar=()=>new Promise(r=>pendentes.push(r))
  el.variacaoManualCorte.value='2';const a=el.variacaoManualCorte.eventos.change()
  el.variacaoManualCorte.value='1';const b=el.variacaoManualCorte.eventos.change()
  pendentes[1]({manual:{id:1}});await b;pendentes[0]({manual:{id:2}});await a
  assert.deepEqual(renderizados,[1])
})
