const {test,beforeEach}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
let criar,seq=0
function el(tag){return {tag,children:[],textContent:'',eventos:{},classList:{add(){}},append(...itens){this.children.push(...itens)},setAttribute(k,v){this[k]=v},addEventListener(k,f){this.eventos[k]=f}}}
const todos=e=>[e,...e.children.flatMap(todos)]
beforeEach(async()=>{
  globalThis.document={createElement:el}
  const urls=fs.readFileSync('src/public/js/pages/manuais/ficha.js','utf8')
  const ficha=await import(`data:text/javascript;base64,${Buffer.from(urls).toString('base64')}#${++seq}`)
  globalThis.__cartaoDeps=ficha
  const fonte=fs.readFileSync('src/public/js/pages/manuais/cartao.js','utf8').replace(/^import[^\n]*\n/gm,'')
  criar=(await import(`data:text/javascript;base64,${Buffer.from('const {urlFotoManual,urlFotoResultadoManual}=globalThis.__cartaoDeps;\n'+fonte).toString('base64')}#${++seq}`)).criarCartaoManual
})
const base={id:8,produto:'CONJUNTO',variacao:'FRENTE E PUNHO',versao:2,nomes_pecas:['BLAZER','VESTIDO']}
test('cartão prioriza foto do resultado, mantém versão visível e só consulta ao abrir',()=>{
  let aberto;const card=criar({...base,tem_foto_resultado:true,foto_peca_id:12},id=>aberto=id)
  const img=todos(card).find(e=>e.tag==='img');assert.equal(img.src,'/manuais-corte/8/resultado/foto?v=2');assert.equal(img.loading,'lazy');assert.equal(img.decoding,'async')
  assert.ok(todos(card).some(e=>e.textContent==='Versão: FRENTE E PUNHO'));assert.equal(aberto,undefined);todos(card).find(e=>e.tag==='button').eventos.click();assert.equal(aberto,8)
})
test('sem foto do resultado usa foto da peça e, sem fotos, mostra um espaço identificado',()=>{
  const comFoto=criar({...base,foto_peca_id:12},()=>{});assert.equal(todos(comFoto).find(e=>e.tag==='img').src,'/manuais-corte/8/pecas/12/foto?v=2')
  const semFoto=criar(base,()=>{});assert.ok(!todos(semFoto).some(e=>e.tag==='img'));assert.ok(todos(semFoto).some(e=>e.textContent==='Sem foto'))
})
test('foto indisponível preserva o cartão e textos são inseridos como texto literal',()=>{
  const card=criar({...base,produto:'<script>literal</script>',tem_foto_resultado:true},()=>{})
  assert.ok(todos(card).some(e=>e.textContent==='<script>literal</script>'))
  const img=todos(card).find(e=>e.tag==='img');img.eventos.error();assert.equal(img.hidden,true);assert.ok(todos(card).some(e=>e.textContent==='Foto indisponível'))
})
test('menu de ações executa somente a opção escolhida e fecha sem abrir a ficha',()=>{
  const acoes=[];const card=criar(base,()=>acoes.push('abrir'),{editar:id=>acoes.push(['editar',id]),duplicar:id=>acoes.push(['duplicar',id]),arquivar:id=>acoes.push(['arquivar',id])})
  const menu=todos(card).find(e=>e.tag==='details');menu.open=true
  const b=todos(card).find(e=>e.textContent==='Duplicar');b.eventos.click()
  assert.deepEqual(acoes,[['duplicar',8]]);assert.equal(menu.open,false)
})
