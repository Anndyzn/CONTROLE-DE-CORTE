const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const aviso=(id='avulso:1',tipo='avulso')=>({id,tipo,horario:'06:00',titulo:'<b>Atenção equipe</b>',mensagem:'Confira a produção.',som:true,inicio_em:'2026-12-02T09:00:00Z',fim_em:'2026-12-02T10:00:00Z'})
const resposta=(ativos=[aviso()])=>({agora:'2026-12-02T09:15:00Z',configuracao:{titulo:'Bom dia!',descricao:'Assuma a mesa.',som:true},ativos})
const proximo=()=>new Promise(setImmediate)
function ambiente({liberado=true,oculto=false,bloqueado=false,simulacao=false,storage=new Map()}={}){
  let dados=resposta(),agora='2026-12-02T09:15:00Z',som=liberado,toques=0,falhar=false,chamadas=0,intervalo
  const eventos={},janelas={}
  class E{
    constructor(tag){this.tag=tag;this.children=[];this.events={};this.attrs={};this.textContent=''}
    append(...filhos){for(const f of filhos){f.pai=this;this.children.push(f)}}
    remove(){if(this.pai)this.pai.children=this.pai.children.filter(f=>f!==this)}
    setAttribute(k,v){this.attrs[k]=v}addEventListener(k,f){this.events[k]=f}
  }
  const body=new E('body'),document={body,visibilityState:oculto?'hidden':'visible',documentElement:{dataset:{ambiente:'teste',login:'teste'}},createElement:t=>new E(t),getElementById:()=>null,addEventListener:(k,f)=>eventos[k]=f}
  const contexto={URLSearchParams,document,Date:class extends Date{static now(){return new Date(agora).getTime()}},
    window:{location:{search:simulacao?'?simularLembrete=1&turno=0730':''},addEventListener:(k,f)=>janelas[k]=f},
    localStorage:{getItem:k=>{if(bloqueado)throw Error();return storage.get(k)||null},setItem:(k,v)=>{if(bloqueado)throw Error();storage.set(k,v)}},
    apiGet:async()=>{chamadas++;if(falhar)throw Error('Offline');return structuredClone(dados)},
    liberarSomAvisos:async()=>{som=true;return true},somAvisosLiberado:()=>som,tocarSomAviso:()=>{if(!som)return false;toques++;return true},setInterval:f=>{intervalo=f}}
  vm.createContext(contexto);vm.runInContext(fs.readFileSync('src/public/js/core/avisos-recebimento.js','utf8').replace(/^import[^\n]*\n/gm,'').replace(/export function/g,'function'),contexto)
  return {body,document,contexto,eventos,janelas,storage,iniciar:()=>contexto.inicializarAvisosSistema(),tick:()=>intervalo(),dados:v=>dados=v,agora:v=>agora=v,falhar:()=>falhar=true,get toques(){return toques},get chamadas(){return chamadas}}
}
function botao(a,texto){return a.body.children[0].children.at(-1).children.find(e=>e.textContent===texto)}
test('recebe mensagens literais, não duplica som e mantém a dispensa ao reabrir a página',async()=>{
  const a=ambiente();a.iniciar();await proximo();assert.equal(a.body.children.length,1);assert.equal(a.body.children[0].children[0].textContent,'<b>Atenção equipe</b>');assert.equal(a.toques,1)
  await a.tick();a.iniciar();assert.equal(a.toques,1)
  botao(a,'Entendi').events.click();await a.tick();assert.equal(a.body.children.length,0)
  const b=ambiente({storage:a.storage});b.iniciar();await proximo();assert.equal(b.body.children.length,0)
})
test('avisos simultâneos são conferidos um por vez, sem perder o lembrete de turno',async()=>{
  const a=ambiente();a.dados(resposta([aviso(),aviso('turno:1:2026-12-02:06:00','turno')]))
  a.iniciar();await proximo();assert.equal(a.body.children.length,1)
  botao(a,'Entendi').events.click();assert.match(a.body.children[0].children[0].textContent,/06:00/);assert.ok(botao(a,'Ver mesas'));assert.equal(a.toques,2)
  botao(a,'Fechar').events.click();assert.equal(a.body.children.length,0)
})
test('aviso cancelado desaparece e aviso antigo expira mesmo se a rede falhar',async()=>{
  const a=ambiente();a.iniciar();await proximo();a.dados(resposta([]));await a.tick();assert.equal(a.body.children.length,0)
  a.dados(resposta([aviso('avulso:2')]));await a.tick();assert.equal(a.body.children.length,1)
  a.falhar();a.agora('2026-12-02T10:01:00Z');await a.tick();assert.equal(a.body.children.length,0)
})
test('som aguarda interação, toca uma vez e respeita silenciar neste computador',async()=>{
  const a=ambiente({liberado:false});a.iniciar();await proximo();assert.equal(a.toques,0);assert.ok(botao(a,'Ativar som'))
  await a.eventos.pointerdown();assert.equal(a.toques,1);await a.tick();assert.equal(a.toques,1)
  botao(a,'Silenciar neste PC').events.click();a.dados(resposta([aviso('avulso:2')]));await a.tick();assert.equal(a.toques,1)
  await botao(a,'Ativar som').events.click();assert.equal(a.toques,2)
})
test('aba oculta aguarda retorno e configuração sem som mantém somente o aviso visual',async()=>{
  const a=ambiente({oculto:true});a.iniciar();await proximo();assert.equal(a.chamadas,0)
  a.document.visibilityState='visible';a.eventos.visibilitychange();await proximo();assert.equal(a.body.children.length,1)
  const b=ambiente();b.dados(resposta([{...aviso(),som:false}]));b.iniciar();await proximo();assert.equal(b.toques,0);assert.equal(botao(b,'Silenciar neste PC'),undefined)
})
test('storage bloqueado mantém a dispensa em memória e simulação não marca avisos reais',async()=>{
  const a=ambiente({bloqueado:true});a.iniciar();await proximo();botao(a,'Entendi').events.click();await a.tick();assert.equal(a.body.children.length,0)
  const b=ambiente({simulacao:true});b.iniciar();await proximo();assert.match(b.body.children[0].children[0].textContent,/SIMULA/)
  botao(b,'Fechar').events.click();await b.tick();assert.equal(b.body.children.length,0);assert.equal(b.storage.size,0)
})

test('fim do expediente lista cortes com links seguros e desaparece ao concluir as pendencias',async()=>{
 const a=ambiente(),fim={...aviso('expediente:2026-12-02:0','expediente'),trabalhos:[{id:3,numero_corte:962,mesa:'MESA 1',operador:'<b>ANA</b>',data:'2026-12-01'}]}
 a.dados(resposta([fim]));a.iniciar();await proximo()
 const todos=e=>[e,...e.children.flatMap(todos)],link=todos(a.body).find(e=>e.textContent==='Abrir lançamento')
 assert.equal(link.href,'index.html?corte=962');assert.equal(link.target,undefined);assert.equal(a.toques,1)
 assert.ok(todos(a.body).some(e=>e.textContent.includes('<b>ANA</b>')))
 await a.tick();assert.equal(a.toques,1)
 a.dados(resposta([{...fim,trabalhos:[{...fim.trabalhos[0],numero_corte:963}]}]));await a.tick();assert.equal(todos(a.body).find(e=>e.textContent==='Abrir lançamento').href,'index.html?corte=963');assert.equal(a.toques,1)
 a.dados(resposta([]));await a.tick();assert.equal(a.body.children.length,0)
})

test('na home, abrir lancamento usa a tela atual sem navegar ou criar aba',async()=>{
 const a=ambiente(),fim={...aviso('expediente:1','expediente'),trabalhos:[{numero_corte:990,mesa:'MESA 3',operador:'SOFIA',data:'2026-12-08'}]}
 const abertos=[];a.contexto.definirAberturaCorteAviso(async n=>abertos.push(n));a.dados(resposta([fim]));a.iniciar();await proximo()
 const todos=e=>[e,...e.children.flatMap(todos)],link=todos(a.body).find(e=>e.textContent==='Abrir lançamento');let prevenido=false
 await link.events.click({preventDefault(){prevenido=true}})
 assert.equal(prevenido,true);assert.deepEqual(abertos,['990']);assert.equal(link.target,undefined)
 prevenido=false;await link.events.click({ctrlKey:true,preventDefault(){prevenido=true}});assert.equal(prevenido,false);assert.equal(abertos.length,1)
})
