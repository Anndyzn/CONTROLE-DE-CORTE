const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
function ambiente(perfil='equipe') {
  const ids={},pedidos=[],eventos={},destino={children:[],append(e){this.children.push(e)}}
  class El {
    constructor(tag){this.tag=tag;this.children=[];this.listeners={};this.hidden=false;this.value='';this.textContent='';this.open=false}
    setAttribute(k,v){this[k]=v}append(...e){this.children.push(...e)}replaceChildren(...e){this.children=e}
    addEventListener(n,f){this.listeners[n]=f}focus(){}reportValidity(){return true}reset(){}showModal(){this.open=true}close(){this.open=false}
    set innerHTML(valor){for(const m of valor.matchAll(/<(\w+)[^>]*id="([^"]+)"/g))ids[m[2]]=new El(m[1]);this.detalhes=new El('details')}
    querySelector(s){return s==='details'?this.detalhes:ids[s.slice(1)]}
  }
  ids.numeroCorteSelecionado=new El('span');ids.numeroCorteSelecionado.textContent='42'
  let dialog,post=async()=>{throw Error('Falha de rede')}
  const document={readyState:'loading',documentElement:{dataset:{perfil}},querySelector:s=>s==='#corteSelecionado .manual-acoes-corte'?destino:null,
    getElementById:id=>ids[id],createElement:tag=>{const e=new El(tag);if(tag==='dialog')dialog=e;return e},body:{append(){}},addEventListener(n,f){eventos[n]=f},dispatchEvent(){}}
  const contexto={document,Event:class{},inicializarCentralCorrecoes(){},crypto:{randomUUID:()=> 'chave-do-envio'},apiGet:async()=>({pedidos:[]}),apiPost:async(url,body)=>{pedidos.push({url,body});return post()}}
  vm.createContext(contexto);vm.runInContext(fs.readFileSync('src/public/js/core/solicitacoes-correcao.js','utf8').replace(/^import[^\n]*\n/gm,'').replace('export function','function'),contexto)
  eventos.DOMContentLoaded()
  return {ids,pedidos,destino,contexto,get dialog(){return dialog},sucesso(){post=async()=>({})},enviar:()=>ids.formSolicitarCorrecao.listeners.submit({preventDefault(){}})}
}
test('pedido conserva os campos e a chave ao repetir falha, e usa o corte selecionado na abertura',async()=>{
  const a=ambiente();a.destino.children[0].listeners.click();a.ids.nomeSolicitarCorrecao.value='OPERADOR';a.ids.descricaoSolicitarCorrecao.value='Corrigir folha final para 24.'
  a.ids.numeroCorteSelecionado.textContent='99';await a.enviar()
  assert.equal(a.pedidos[0].body.numero_corte,'42');assert.equal(a.ids.descricaoSolicitarCorrecao.value,'Corrigir folha final para 24.');assert.match(a.ids.estadoSolicitarCorrecao.textContent,/campos foram mantidos/)
  a.sucesso();await a.enviar();assert.equal(a.pedidos[1].body.chave_envio,a.pedidos[0].body.chave_envio);assert.equal(a.ids.formSolicitarCorrecao.hidden,true);assert.match(a.ids.estadoSolicitarCorrecao.textContent,/Pedido enviado/)
})
test('admin não recebe botão da equipe e descrições/respostas são mostradas como texto',()=>{
  const a=ambiente('admin');assert.equal(a.destino.children.length,0)
  const pedido={status:'ATENDIDA',solicitante:'<img onerror=x>',descricao:'<script>erro</script>',retorno:'<b>Corrigido</b>'}
  a.contexto.pedido=pedido
  const resumo=vm.runInContext('criarResumoPedido(pedido)',a.contexto)
  assert.equal(resumo.children[1].textContent,pedido.descricao);assert.equal(resumo.children[1].children.length,0);assert.match(resumo.children[2].textContent,/<b>Corrigido<\/b>/)
})
