const {test,beforeEach}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
let mod,ids,topo,resumo,pedido,leituras,gravacoes,falhar,intervalo,seq=0
function elemento(tag='div'){
 const e={tag,children:[],textContent:'',className:'',events:{},attrs:{},hidden:false,disabled:false,dataset:{},style:{},open:false,
 append(...cs){for(const c of cs){c.parent=this;this.children.push(c)}},replaceChildren(...cs){this.children=[];this.append(...cs)},remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this)},
 querySelector(s){return ids[s.slice(1)]},setAttribute(k,v){this.attrs[k]=v},addEventListener(n,f){this.events[n]=f},showModal(){this.open=true},close(){this.open=false;this.events.close?.()}}
 e.classList={remove:c=>{e.className=e.className.replace(c,'').trim()}}
 Object.defineProperty(e,'id',{set(v){this._id=v;ids[v]=this},get(){return this._id}})
 Object.defineProperty(e,'innerHTML',{set(v){for(const m of v.matchAll(/<([a-z]+)[^>]*id="([^"]+)"/g)){const c=elemento(m[1]);c.id=m[2];this.append(c)}}})
 return e
}
const flush=()=>new Promise(setImmediate)
beforeEach(async t=>{
 ids={};topo=elemento();resumo={pendentes:0,nao_vistas:1};pedido={id:2,numero_corte:9,produto:'EXEMPLO',solicitante:'ANA',status:'ATENDIDA',descricao:'Corrigir folha',retorno:'Folha corrigida para 24',versao:1,visto_em:null};leituras=[];gravacoes=[];falhar=false
 globalThis.document={documentElement:{dataset:{perfil:'equipe'}},visibilityState:'visible',getElementById:id=>ids[id],createElement:elemento,querySelector:s=>s==='.header-actions'?topo:null,body:elemento(),addEventListener(){}}
 globalThis.window={addEventListener(){}}
 t.mock.method(globalThis,'setInterval',(f)=>{intervalo=f;return 1})
 globalThis.__centralDeps={apiGet:async u=>{leituras.push(u);if(u.endsWith('/resumo'))return {...resumo};return {pedidos:u.includes('filtro=novas')&&pedido.visto_em?[]:[{...pedido}],proximo_cursor:null}},
 apiPut:async(u,b)=>{gravacoes.push({u,b});if(falhar)throw Error('Falha de rede');pedido.visto_em='2026-12-10T10:00:00Z';resumo.nao_vistas=0;return {pedido:{...pedido}}},
 definirCarregamento(b,ativo,original,andamento){b.disabled=ativo;b.textContent=ativo?andamento:original}}
 const code=fs.readFileSync('src/public/js/core/correcoes-notificacoes.js','utf8').replace(/^import[^\n]*\n/gm,'')
 mod=await import(`data:text/javascript;base64,${Buffer.from('const {apiGet,apiPut,definirCarregamento}=globalThis.__centralDeps;\n'+code).toString('base64')}#${++seq}`)
})
function iniciar(){mod.inicializarCentralCorrecoes()}
const todos=e=>[e,...e.children.flatMap(todos)]
const mensagem=card=>todos(card).find(e=>e.className==='central-correcao-mensagem central-correcao-resposta').children[1]
const botaoVisto=card=>todos(card).find(e=>e.tag==='button')
test('mostra contador e resposta sem abrir o corte nem marcar automaticamente',async()=>{
 iniciar();await flush();const botao=ids.abrirCentralCorrecoes,badge=botao.children[1]
 assert.equal(badge.textContent,'1');assert.equal(badge.hidden,false)
 await botao.events.click();await flush()
 assert.equal(ids.listaCentralCorrecoes.children.length,1);assert.equal(gravacoes.length,0)
 assert.match(mensagem(ids.listaCentralCorrecoes.children[0]).textContent,/Folha corrigida para 24/)
 assert.ok(leituras.includes('/solicitacoes-correcao/caixa?filtro=novas'))
})
test('marcar visto atualiza contador e preserva resposta no histórico',async()=>{
 iniciar();await flush();await ids.abrirCentralCorrecoes.events.click();await flush()
 const card=ids.listaCentralCorrecoes.children[0],b=botaoVisto(card)
 await b.events.click();assert.deepEqual(gravacoes,[{u:'/solicitacoes-correcao/2/visto',b:{versao:1}}])
 assert.equal(ids.abrirCentralCorrecoes.children[1].hidden,true);assert.match(mensagem(card).textContent,/corrigida/)
 ids.correcoesHistorico.events.click();await flush();assert.equal(ids.listaCentralCorrecoes.children.length,1)
 assert.equal(todos(ids.listaCentralCorrecoes.children[0]).some(c=>c.tag==='button'),false)
})
test('falha ao marcar mantém destaque e permite tentar de novo',async()=>{
 iniciar();await flush();await ids.abrirCentralCorrecoes.events.click();await flush();falhar=true
 const card=ids.listaCentralCorrecoes.children[0],b=botaoVisto(card);await b.events.click()
 assert.equal(b.disabled,false);assert.equal(ids.abrirCentralCorrecoes.children[1].hidden,false)
 assert.match(card.children.at(-1).textContent,/Falha de rede/)
})
test('perfil desconhecido sem central; aba oculta nao consulta em segundo plano',async()=>{
 document.documentElement.dataset.perfil='desconhecido';iniciar();assert.equal(topo.children.length,0)
 document.documentElement.dataset.perfil='equipe';iniciar();await flush();const antes=leituras.length
 document.visibilityState='hidden';await intervalo();assert.equal(leituras.length,antes)
})

test('separa pedido e resposta com datas locais e conteudo seguro',async()=>{
 pedido.criado_em='2026-12-10T12:00:00Z';pedido.atendido_em='2026-12-10T13:30:00Z'
 pedido.descricao='<img onerror=erro>';pedido.retorno='<b>Corrigido</b>'
 iniciar();await flush();await ids.abrirCentralCorrecoes.events.click();await flush()
 const card=ids.listaCentralCorrecoes.children[0],itens=todos(card)
 assert.equal(mensagem(card).textContent,pedido.retorno);assert.equal(mensagem(card).children.length,0)
 assert.ok(itens.some(e=>e.textContent===pedido.descricao&&e.children.length===0))
 const datas=itens.filter(e=>e.tag==='time')
 assert.equal(datas.length,2);assert.match(datas[0].textContent,/09:00/);assert.match(datas[1].textContent,/10:30/)
})
test('pedido pendente sem resposta ou acao de marcar visto',async()=>{
 pedido.status='PENDENTE';resumo={pendentes:1,nao_vistas:0}
 iniciar();await flush();await ids.abrirCentralCorrecoes.events.click();await flush()
 const itens=todos(ids.listaCentralCorrecoes.children[0])
 assert.ok(itens.some(e=>e.textContent==='Aguardando'))
 assert.equal(itens.some(e=>e.tag==='button'),false)
 assert.equal(itens.some(e=>e.className.includes('central-correcao-resposta')),false)
})

test('admin acompanha pendentes sem marcar resposta como vista pela equipe',async()=>{
 document.documentElement.dataset.perfil='admin';resumo={pendentes:2,nao_vistas:1}
 iniciar();await flush();assert.equal(ids.abrirCentralCorrecoes.children[1].textContent,'2')
 await ids.abrirCentralCorrecoes.events.click();await flush()
 assert.ok(leituras.includes('/solicitacoes-correcao/caixa?filtro=pendentes'))
 assert.equal(botaoVisto(ids.listaCentralCorrecoes.children[0]),undefined)
 assert.equal(gravacoes.length,0)
})
test('admin recebe atalho para atender pedidos pendentes',async()=>{
 document.documentElement.dataset.perfil='admin';pedido.status='PENDENTE';resumo={pendentes:1,nao_vistas:0}
 iniciar();await flush();await ids.abrirCentralCorrecoes.events.click();await flush()
 const link=todos(ids.listaCentralCorrecoes.children[0]).find(e=>e.tag==='a')
 assert.equal(link.href,'admin.html?corte=9')
 let abriu=false,preveniu=false,buscou=false;ids.abaCorrecoesAdmin={click(){abriu=true}}
 ids.numeroCorteAdmin={value:'',scrollIntoView(){}};ids.buscarCorteAdmin={click(){buscou=true}}
 link.events.click({preventDefault(){preveniu=true}})
 assert.equal(abriu,true);assert.equal(preveniu,true)
 assert.equal(buscou,true);assert.equal(ids.numeroCorteAdmin.value,9)
})
