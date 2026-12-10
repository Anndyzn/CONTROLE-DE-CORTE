const {test,beforeEach}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
let mod,els,confirm,requests,seq=0,observer
class E {
 constructor(tag='div'){this.tag=tag;this.children=[];this.value='';this.textContent='';this.dataset={};this.style={};this.disabled=false;this.events={};this.attrs={};const set=new Set();this.classList={contains:c=>set.has(c),toggle:(c,on)=>on?set.add(c):set.delete(c)}}
 append(...a){a.forEach(x=>x.parent=this);this.children.push(...a)}
 replaceChildren(){this.children=[]}
 addEventListener(n,fn){this.events[n]=fn}
 setAttribute(n,v){this.attrs[n]=v}
 getAttribute(n){return this.attrs[n]??null}
 removeAttribute(n){delete this.attrs[n]}
 querySelectorAll(s){return this.children.flatMap(c=>[...(s.split(',').includes(c.tag)?[c]:[]),...c.querySelectorAll(s)])}
 querySelector(s){return this.querySelectorAll(s)[0]}
 remove(){this.parent.children=this.parent.children.filter(c=>c!==this)}
 focus(){this.focused=true}
}
beforeEach(async()=>{
 const ids=['formItensCorte','gradePis','linhasGradePis','estadoGradePis','totaisGradePis','modeloItem','tecidoItem','tecidoOutro','modoPiGrade','modoPiIndividual','adicionarCorPi','corItem','coresGradePis','numeroCorteSelecionado','numeroCorte','rascunhoGradeAviso','restaurarGradePis','salvarGradePis','itemEditandoId']
 els=Object.fromEntries(ids.map(id=>[id,new E(id.endsWith('Item')||id==='tecidoOutro'?'input':'div')]))
 els.formItensCorte.append(els.modeloItem,els.tecidoItem,els.tecidoOutro,els.gradePis,els.salvarGradePis)
 els.gradePis.append(els.linhasGradePis)
 els.corItem.options=[{value:''},{value:'BRANCO'},{value:'BEGE'},{value:'OUTRA'}]
 els.numeroCorteSelecionado.textContent='950';els.numeroCorte.value='950';els.modeloItem.value='CONJUNTO FEMININO';els.tecidoItem.value='OXFORD'
 document={getElementById:id=>els[id],createElement:tag=>new E(tag)}
 const mem=new Map();globalThis.sessionStorage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)}
 globalThis.MutationObserver=class {constructor(fn){observer=fn}observe(){}}
 requests=[];confirm=async()=>false
 globalThis.__grid={apiPost:async(u,b)=>requests.push({u,b}),confirmarAcao:(...a)=>confirm(...a),mostrarToast(){},definirCarregamento(){},carregarItensCorte:async()=>{},carregarPisPendentes(){},limparRascunhoGrupo(){},versaoRascunho(){return 0},validarValoresItem:v=>Object.values(v).some(x=>!Number.isFinite(Number(x))||Number(x)<0)?'Invalid values':null}
 const source=fs.readFileSync('src/public/js/pages/index/grade-pis.js','utf8').replace(/^import[^\n]*\n/gm,'')
 mod=await import(`data:text/javascript;base64,${Buffer.from(`const {${Object.keys(__grid)}}=globalThis.__grid;\n`+source).toString('base64')}#${++seq}`)
 mod.inicializarGradePis()
})
function fill(cor='BRANCO'){
 const row=els.linhasGradePis.children.at(-1)
 const inputs=Object.fromEntries(row.querySelectorAll('input').map(i=>[i.name,i]));inputs.cor.value=cor;inputs.metragem_usada.value='0';inputs.quantidade_pecas.value='22';inputs.cor.events.input()
}
test('validates mandatory values, accepts zero consumption and rejects duplicate colors',()=>{
 const row={cor:' branco ',metragem_usada:0,quantidade_pecas:22}
 assert.equal(mod.validarLinhasGrade([row,{}],'MODELO','OXFORD')[0].metragem_usada,0)
 assert.throws(()=>mod.validarLinhasGrade([row,{...row,cor:'BRANCO'}],'MODELO','OXFORD'),/repetida/)
 assert.throws(()=>mod.validarLinhasGrade([{...row,metragem_usada:-1}],'MODELO','OXFORD'))
 assert.throws(()=>mod.validarLinhasGrade([{cor:'BRANCO'}],'MODELO','OXFORD'))
})
test('cancel retains rows and acceptance sends all colors in one request',async()=>{
 fill();els.adicionarCorPi.events.click();fill('BEGE')
 await els.salvarGradePis.events.click();assert.equal(requests.length,0);assert.equal(els.linhasGradePis.children.length,2)
 confirm=async()=>true;await els.salvarGradePis.events.click()
 assert.equal(requests.length,1);assert.equal(requests[0].u,'/itens-corte/lote');assert.equal(requests[0].b.itens.length,2)
 assert.equal(requests[0].b.numero_corte,950);assert.equal(els.gradePis.dataset.pendente,'false')
})
test('changing the cut while reviewing never submits the previous rows',async()=>{
 fill();confirm=async()=>{els.numeroCorteSelecionado.textContent='951';els.numeroCorte.value='951';observer();return true}
 await els.salvarGradePis.events.click();assert.equal(requests.length,0)
 assert.equal(els.gradePis.dataset.pendente,'false')
})

test('optional consumption fields stay visible and survive a draft',async()=>{
 fill()
 const row=els.linhasGradePis.children[0],inputs=Object.fromEntries(row.querySelectorAll('input').map(i=>[i.name,i]))
 assert.equal(row.querySelector('details'),undefined)
 inputs.sobra_metros.value='2.5';inputs.perda_metros.value='1';inputs.metros_faltantes.value='3';inputs.sobra_metros.events.input()
 els.numeroCorteSelecionado.textContent='951';els.numeroCorte.value='951';observer()
 els.numeroCorteSelecionado.textContent='950';els.numeroCorte.value='950';observer();els.restaurarGradePis.events.click()
 const restaurados=Object.fromEntries(els.linhasGradePis.children[0].querySelectorAll('input').map(i=>[i.name,i.value]))
 assert.equal(restaurados.sobra_metros,'2.5');assert.equal(restaurados.perda_metros,'1');assert.equal(restaurados.metros_faltantes,'3')
 confirm=async()=>true;await els.salvarGradePis.events.click()
 assert.equal(requests[0].b.itens[0].sobra_metros,2.5);assert.equal(requests[0].b.itens[0].perda_metros,1);assert.equal(requests[0].b.itens[0].metros_faltantes,3)
})

test('draft colors belong to their cut and are restored only when requested',()=>{
 fill('BRANCO')
 els.numeroCorteSelecionado.textContent='951';els.numeroCorte.value='951';observer()
 assert.equal(els.gradePis.dataset.pendente,'false')
 fill('BEGE')
 els.numeroCorteSelecionado.textContent='950';els.numeroCorte.value='950';observer()
 assert.equal(els.rascunhoGradeAviso.hidden,false)
 els.restaurarGradePis.events.click()
 assert.equal(els.linhasGradePis.children[0].querySelector('input').value,'BRANCO')
 assert.equal(els.gradePis.dataset.pendente,'true')
})

test('totals update after typing, restoring, removing and saving rows',async()=>{
 fill();let row=els.linhasGradePis.children[0],inputs=Object.fromEntries(row.querySelectorAll('input').map(i=>[i.name,i]))
 inputs.metragem_usada.value='12.5';inputs.metragem_usada.events.input()
 els.adicionarCorPi.events.click();fill('BEGE')
 assert.deepEqual(mod.calcularTotaisGrade([{cor:' branco ',metragem_usada:12.5,quantidade_pecas:22},{cor:'BRANCO',metragem_usada:-1,quantidade_pecas:'invalid'}]),{cores:1,metragem:12.5,pecas:22})
 assert.match(els.totaisGradePis.textContent,/2 cor\(es\).*12,5 m.*44/)
 els.linhasGradePis.children[1].querySelector('button').events.click()
 assert.match(els.totaisGradePis.textContent,/1 cor\(es\).*12,5 m.*22/)
 els.numeroCorteSelecionado.textContent='951';els.numeroCorte.value='951';observer()
 assert.match(els.totaisGradePis.textContent,/0 cor\(es\).*0 m.*0/)
 els.numeroCorteSelecionado.textContent='950';els.numeroCorte.value='950';observer();els.restaurarGradePis.events.click()
 assert.match(els.totaisGradePis.textContent,/1 cor\(es\).*12,5 m.*22/)
 confirm=async()=>true;await els.salvarGradePis.events.click()
 assert.match(els.totaisGradePis.textContent,/0 cor\(es\).*0 m.*0/)
})

test('missing field highlights the actual row after a blank row and preserves its help',async()=>{
 els.adicionarCorPi.events.click();fill('BEGE')
 const row=els.linhasGradePis.children[1],input=row.querySelectorAll('input').find(i=>i.name==='metragem_usada')
 input.value='';input.setAttribute('aria-describedby','ajudaOriginal')
 await els.salvarGradePis.events.click()
 assert.equal(requests.length,0);assert.equal(input.attrs['aria-invalid'],'true');assert.equal(input.focused,true)
 assert.match(els.estadoGradePis.textContent,/Linha 2/);assert.equal(row.classList.contains('pi-linha-erro'),true)
 input.value='0';input.events.input()
 assert.equal(input.attrs['aria-invalid'],undefined);assert.equal(input.attrs['aria-describedby'],'ajudaOriginal')
 assert.equal(row.classList.contains('pi-linha-erro'),false)
})

test('duplicates and negative values focus the relevant field',async()=>{
 fill();els.adicionarCorPi.events.click();fill('BRANCO')
 const inputs=Object.fromEntries(els.linhasGradePis.children[1].querySelectorAll('input').map(i=>[i.name,i]))
 await els.salvarGradePis.events.click();assert.equal(inputs.cor.attrs['aria-invalid'],'true')
 inputs.cor.value='BEGE';inputs.cor.events.input();inputs.perda_metros.value='-1'
 await els.salvarGradePis.events.click();assert.equal(inputs.perda_metros.attrs['aria-invalid'],'true');assert.equal(requests.length,0)
})

test('missing product or other fabric focuses the shared field',async()=>{
 fill();els.modeloItem.value=''
 await els.salvarGradePis.events.click();assert.equal(els.modeloItem.attrs['aria-invalid'],'true')
 els.modeloItem.value='MODELO';els.modeloItem.events.input();els.tecidoItem.value='OUTRA';els.tecidoOutro.value=''
 await els.salvarGradePis.events.click();assert.equal(els.tecidoOutro.attrs['aria-invalid'],'true');assert.equal(requests.length,0)
})

test('keyboard adds one color without saving and renumbers labels after removal',()=>{
 const key={key:'Enter',ctrlKey:true,preventDefault(){this.prevented=true}}
 els.gradePis.events.keydown(key)
 assert.equal(key.prevented,true);assert.equal(els.linhasGradePis.children.length,2)
 assert.equal(els.linhasGradePis.children[1].querySelector('input').focused,true);assert.equal(requests.length,0)
 els.gradePis.events.keydown({...key,repeat:true});assert.equal(els.linhasGradePis.children.length,2)
 els.linhasGradePis.children[0].querySelector('button').events.click()
 assert.match(els.linhasGradePis.children[0].querySelector('input').attrs['aria-label'],/linha 1/)
 els.modoPiIndividual.events.click();els.gradePis.events.keydown(key);assert.equal(els.linhasGradePis.children.length,1)
})
