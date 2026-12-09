const {test,beforeEach}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
let mod,els,urls,consultar,seq=0
function el(tag='div'){
 const e={tag,children:[],style:{},attrs:{},events:{},textContent:'',hidden:false,disabled:false,append(...c){this.children.push(...c)},appendChild(c){this.children.push(c)},setAttribute(k,v){this.attrs[k]=v},addEventListener(n,f){this.events[n]=f}}
 Object.defineProperty(e,'innerHTML',{set(){this.children=[]}});return e
}
const registro=id=>({id,data:'2026-12-09',turno:'1 TURNO',operador:'ANA',hora_inicio:'06:00',hora_fim:'10:00',folha_inicio:0,folha_parou:0,atividade:'RISCO',status_atividade:'RISCO FINALIZADO'})
beforeEach(async()=>{
 els=Object.fromEntries(['numeroCorteSelecionado','historicoCorte','conteudoHistorico','estadoHistorico','maisHistoricoCorte','historicoVazio','alternarHistorico'].map(id=>[id,el()]))
 els.numeroCorteSelecionado.textContent='9';els.conteudoHistorico.style.display='none';urls=[]
 consultar=async()=>({registros:[registro(40)],proximo_cursor:null})
 globalThis.document={getElementById:id=>els[id],createElement:el}
 globalThis.__histDeps={apiGet:async u=>{urls.push(u);return consultar(u)},formatarData:d=>d,calcularDuracao:()=> '4h'}
 const code=fs.readFileSync('src/public/js/pages/index/historico.js','utf8').replace(/^import[^\n]*\n/gm,'')
 mod=await import(`data:text/javascript;base64,${Buffer.from('const {apiGet,formatarData,calcularDuracao}=globalThis.__histDeps;\n'+code).toString('base64')}#${++seq}`)
 mod.inicializarHistoricoUI()
})
test('abrir corte não busca histórico; abrir o painel busca só os mais recentes',async()=>{
 await mod.carregarHistorico(9);assert.equal(urls.length,0)
 els.alternarHistorico.events.click();await new Promise(setImmediate)
 assert.deepEqual(urls,['/producao/9?limite=30']);assert.equal(els.historicoCorte.children.length,1)
 assert.equal(els.historicoCorte.children[0].children[8].textContent,'RISCO FINALIZADO')
 els.alternarHistorico.events.click();await mod.carregarHistorico(9);assert.equal(urls.length,1)
})
test('anteriores são acrescentados por cursor e o botão desaparece no fim',async()=>{
 consultar=async u=>u.includes('antes=40')?{registros:[registro(39)],proximo_cursor:null}:{registros:[registro(40)],proximo_cursor:40}
 els.conteudoHistorico.style.display='block';await mod.carregarHistorico(9)
 await mod.carregarHistorico(9,{mais:true});assert.match(urls[1],/antes=40/)
 assert.equal(els.historicoCorte.children.length,2);assert.equal(els.maisHistoricoCorte.hidden,true)
})
test('resposta atrasada de outro corte não troca o histórico atual',async()=>{
 let resolver;consultar=()=>new Promise(r=>resolver=r);els.conteudoHistorico.style.display='block'
 const antiga=mod.carregarHistorico(9);els.numeroCorteSelecionado.textContent='10';consultar=async()=>({registros:[registro(100)],proximo_cursor:null})
 await mod.carregarHistorico(10);resolver({registros:[registro(40)],proximo_cursor:null});await antiga
 assert.equal(els.historicoCorte.children.length,1);assert.equal(urls.length,2)
})
test('erro oferece nova tentativa sem apresentar vazio como resultado',async()=>{
 consultar=async()=>{throw Error('rede')};els.conteudoHistorico.style.display='block';await mod.carregarHistorico(9)
 assert.equal(els.maisHistoricoCorte.textContent,'Tentar novamente');assert.equal(els.maisHistoricoCorte.disabled,false)
 consultar=async()=>({registros:[],proximo_cursor:null});await mod.carregarHistorico(9)
 assert.equal(els.historicoVazio.style.display,'block');assert.equal(els.maisHistoricoCorte.hidden,true)
})
