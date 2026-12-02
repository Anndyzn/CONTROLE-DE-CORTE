const {test,beforeEach}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
let modulo,body,seq=0
const todos=e=>[e,...e.children.flatMap(todos)]
function el(tag){return {tag,children:[],eventos:{},style:{},clientWidth:900,clientHeight:500,naturalWidth:2000,naturalHeight:1000,append(...es){this.children.push(...es)},addEventListener(n,f){this.eventos[n]=f},setAttribute(n,v){this[n]=v},showModal(){this.open=true},close(){this.open=false}}}
beforeEach(async()=>{
  body=el('body');globalThis.document={body,createElement:el,getElementById:id=>todos(body).find(e=>e.id===id)};globalThis.window={addEventListener(){}}
  const s=fs.readFileSync('src/public/js/pages/manuais/ficha.js','utf8');modulo=await import(`data:text/javascript;base64,${Buffer.from(s).toString('base64')}#${++seq}`)
})
test('zoom e rotação são locais; ajustar à tela restaura posição sem mudar a foto original',()=>{
  modulo.visualizarFotoManual('/foto-original','Risco Blazer')
  const dialog=body.children[0],img=todos(dialog).find(e=>e.tag==='img'),moldura=todos(dialog).find(e=>e.className==='visualizador-moldura')
  assert.equal(img.hidden,true);img.eventos.load();assert.equal(img.hidden,false);assert.equal(moldura.style.width,'872px')
  todos(dialog).find(e=>e.textContent==='+').eventos.click();assert.equal(moldura.style.width,'1090px')
  todos(dialog).find(e=>e.textContent==='Girar 90°').eventos.click();assert.match(img.style.transform,/rotate\(90deg\)/);assert.equal(img.src,'/foto-original')
  todos(dialog).find(e=>e.textContent==='Ajustar à tela').eventos.click();assert.match(img.style.transform,/rotate\(0deg\)/);assert.equal(moldura.style.width,'872px')
})
test('abrir outra foto reinicia a visualização e erro de imagem bloqueia os controles',()=>{
  modulo.visualizarFotoManual('/foto1');const d=body.children[0],img=todos(d).find(e=>e.tag==='img')
  img.eventos.load();todos(d).find(e=>e.textContent==='Girar 90°').eventos.click();d.close()
  modulo.visualizarFotoManual('/foto2');assert.equal(img.hidden,true);img.eventos.error()
  assert.equal(todos(d).find(e=>e.textContent==='+').disabled,true);assert.equal(img.src,'/foto2')
})
