const {test,beforeEach}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
let mod,container,timers,seq=0
function el(){
 const classes=new Set(),e={children:[],dataset:{},style:{},textContent:'',attrs:{},events:{},classList:{contains:c=>classes.has(c),add:c=>classes.add(c)},
 appendChild(c){c.parent=this;this.children.push(c)},contains(c){return this.children.includes(c)},remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this)},
 querySelector(s){return this.parts[s]},addEventListener(n,f){this.events[n]=f},setAttribute(n,v){this.attrs[n]=v},getBoundingClientRect(){return {width:160}}}
 Object.defineProperty(e,'innerHTML',{set(v){this.parts=Object.fromEntries(['.toast-fechar','.toast-titulo','.toast-mensagem'].map(k=>[k,el()]));this.html=v}})
 return e
}
beforeEach(async t=>{
 container=el();timers=new Map();let id=0
 globalThis.document={getElementById:()=>container,createElement:el}
 mod=await import(`data:text/javascript;base64,${Buffer.from(fs.readFileSync('src/public/js/core/ui.js','utf8')).toString('base64')}#${++seq}`)
 t.mock.method(globalThis,'setTimeout',(f,ms)=>{timers.set(++id,{f,ms});return id});t.mock.method(globalThis,'clearTimeout',i=>timers.delete(i))
})
test('aviso repetido renova o prazo sem empilhar; conteúdos são tratados como texto',()=>{
 mod.mostrarToast('<img src=x>', 'atencao','Confira',1000);const aviso=container.children[0]
 mod.mostrarToast('<img src=x>', 'atencao','Confira',1000)
 assert.equal(container.children.length,1);assert.equal(timers.size,1)
 assert.equal(aviso.querySelector('.toast-mensagem').textContent,'<img src=x>');assert.doesNotMatch(aviso.html,/<img/)
})
test('no máximo três avisos ficam visíveis e o botão permite fechar',()=>{
 for(let i=0;i<4;i++)mod.mostrarToast('Aviso '+i)
 assert.equal(container.children.length,3);assert.equal(container.children[0].querySelector('.toast-mensagem').textContent,'Aviso 1')
 const ultimo=container.children[2];ultimo.querySelector('.toast-fechar').events.click()
 const fim=[...timers.values()].find(t=>t.ms===220);fim.f();assert.equal(container.children.length,2)
})
test('botão exibe salvamento, bloqueia, preserva largura e restaura cada rótulo atual',()=>{
 const b=el();b.textContent='Salvar turno de risco';b.style.minWidth=''
 mod.definirCarregamento(b,true,'Salvar turno de risco','Salvando turno...')
 assert.equal(b.disabled,true);assert.equal(b.textContent,'Salvando turno...');assert.equal(b.style.minWidth,'160px');assert.equal(b.attrs['aria-busy'],'true')
 mod.definirCarregamento(b,false);assert.equal(b.textContent,'Salvar turno de risco');assert.equal(b.disabled,false);assert.equal(b.style.minWidth,'')
 b.textContent='Salvar produção';mod.definirCarregamento(b,true,'Salvar produção','Salvando turno...');mod.definirCarregamento(b,false)
 assert.equal(b.textContent,'Salvar produção')
})
