const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const proximo=()=>new Promise(setImmediate)
function ambiente(){
  const ids={},pedidos=[],config={versao:2,ativo:true,som:true,dias_uteis:true,titulo:'Frase atual',descricao:'Assuma sua mesa.',horarios:['06:00','07:30']}
  let confirmar=true,salvarFalha=false,enviarFalha=true,toques=0
  class E{
    constructor(){this.children=[];this.listeners={};this.value='';this.checked=false;this.disabled=false}
    addEventListener(n,f){this.listeners[n]=f}append(...e){for(const v of e){v.pai=this;this.children.push(v)}}replaceChildren(...e){this.children=[];this.append(...e)}
    remove(){this.pai.children=this.pai.children.filter(v=>v!==this)}setAttribute(){}reportValidity(){return true}reset(){}
    querySelectorAll(){return this.children.flatMap(v=>v.children).filter(v=>v.type==='time')}
  }
  for(const m of fs.readFileSync('src/public/admin.html','utf8').matchAll(/id="([^"]+)"/g))ids[m[1]]=new E()
  ids.modoEnvioAviso.value='agora';ids.duracaoEnvioAviso.value='60'
  const c={document:{getElementById:id=>ids[id],createElement:()=>new E()},crypto:{randomUUID:()=> 'uuid-estavel'},Event:class{},window:{dispatchEvent(){}},
    confirmarAcao:async()=>confirmar,apiGet:async()=>({configuracao:structuredClone(config),avisos:[]}),
    apiPut:async(url,body)=>{pedidos.push({url,body});if(salvarFalha)throw Error('Configuração alterada em outra tela');return {configuracao:{...body,versao:3}}},
    apiPost:async(url,body)=>{pedidos.push({url,body});if(enviarFalha)throw Error('Falha de rede');return {aviso:{id:1}}},apiDelete:async()=>({ok:true}),liberarSomAvisos:async()=>true,tocarSomAviso:()=>{toques++;return true}}
  vm.createContext(c);vm.runInContext(fs.readFileSync('src/public/js/admin/avisos.js','utf8').replace(/^import[^\n]*\n/gm,'').replace('export function','function'),c)
  c.inicializarAvisosAdmin()
  return {ids,pedidos,negarRecarga(){confirmar=false},conflito(){salvarFalha=true},enviarOk(){enviarFalha=false},get toques(){return toques}}
}
test('Admin carrega os horários e mantém edição local quando salvar conflita ou recarga é cancelada',async()=>{
  const a=ambiente();await proximo();assert.equal(a.ids.tituloAvisosAdmin.value,'Frase atual');assert.equal(a.ids.horariosAvisosAdmin.children.length,2)
  a.ids.tituloAvisosAdmin.value='Minha nova frase';a.ids.formConfigAvisos.listeners.input();a.conflito()
  await a.ids.formConfigAvisos.listeners.submit({preventDefault(){}})
  assert.equal(a.ids.tituloAvisosAdmin.value,'Minha nova frase');assert.match(a.ids.estadoConfigAvisos.textContent,/campos foram mantidos/);assert.equal(a.ids.camposConfigAvisos.disabled,false)
  a.negarRecarga();await a.ids.recarregarConfigAvisos.listeners.click();assert.equal(a.ids.tituloAvisosAdmin.value,'Minha nova frase')
})
test('aviso avulso repete a chave após falha, envia data de Brasília e teste de som não publica mensagem',async()=>{
  const a=ambiente();await proximo();a.ids.tituloEnvioAviso.value='Alerta';a.ids.mensagemEnvioAviso.value='Confira a mesa.'
  a.ids.modoEnvioAviso.value='agendar';a.ids.modoEnvioAviso.listeners.change();a.ids.dataEnvioAviso.value='2026-12-03T08:10';assert.equal(a.ids.dataEnvioAviso.required,true)
  await a.ids.formEnviarAviso.listeners.submit({preventDefault(){}});assert.equal(a.ids.mensagemEnvioAviso.value,'Confira a mesa.')
  a.enviarOk();await a.ids.formEnviarAviso.listeners.submit({preventDefault(){}})
  assert.equal(a.pedidos[0].body.chave_envio,a.pedidos[1].body.chave_envio);assert.equal(a.pedidos[0].body.agendamento,'2026-12-03T08:10')
  await a.ids.testarSomAvisos.listeners.click();assert.equal(a.toques,1);assert.equal(a.pedidos.length,2)
})
