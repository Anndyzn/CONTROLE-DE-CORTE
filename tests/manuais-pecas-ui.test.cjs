const {test,beforeEach}=require('node:test')
const assert=require('node:assert/strict'),fs=require('node:fs')
let seq=0,editor,raiz,controles,ficha,confirmar,erros,fotoEditor
function elemento(tag='div'){
  return {tag,value:'',textContent:'',children:[],eventos:{},files:[],checked:false,hidden:false,disabled:false,
    append(...itens){for(const e of itens){e.pai=this;this.children.push(e)}},replaceChildren(){this.children=[]},setAttribute(n,v){this[n]=v},getAttribute(n){return this[n]},focus(){},
    addEventListener(n,f){this.eventos[n]=f},remove(){this.pai.children=this.pai.children.filter(x=>x!==this)},
    after(e){this.pai.append(e)},removeAttribute(n){delete this[n]},classList:{add(){},toggle:()=>true}}
}
const todos=e=>[e,...e.children.flatMap(todos)]
beforeEach(async()=>{
  controles={adicionarPecaManual:elemento('button'),camposManual:elemento('fieldset')};raiz=elemento();erros=[];confirmar=true
  globalThis.document={getElementById:id=>controles[id],createElement:elemento}
  const importar=async p=>import(`data:text/javascript;base64,${Buffer.from(fs.readFileSync(p,'utf8').replace(/^import[^\n]*\n/gm,'')).toString('base64')}#${++seq}`)
  ficha=await importar('src/public/js/pages/manuais/ficha.js')
  globalThis.__fotoEditorDeps={prepararFotoManual:async()=>{throw new Error('Imagem inválida')}}
  const sourceFoto=fs.readFileSync('src/public/js/pages/manuais/foto-editor.js','utf8').replace(/^import[^\n]*\n/gm,'')
  fotoEditor=await import(`data:text/javascript;base64,${Buffer.from('const {prepararFotoManual}=globalThis.__fotoEditorDeps;\n'+sourceFoto).toString('base64')}#${++seq}`)
  globalThis.__pecasDeps={urlFotoManual:ficha.urlFotoManual,confirmarAcao:async()=>confirmar,criarEditorFotos:fotoEditor.criarEditorFotos}
  const source=fs.readFileSync('src/public/js/pages/manuais/pecas-editor.js','utf8').replace(/^import[^\n]*\n/gm,'')
  const m=await import(`data:text/javascript;base64,${Buffer.from('const {urlFotoManual,confirmarAcao,criarEditorFotos}=globalThis.__pecasDeps;\n'+source).toString('base64')}#${++seq}`)
  editor=m.criarEditorPecas(raiz,{alterar(){},erro:m=>erros.push(m)})
})
test('editor inicia simples; adicionar peça identifica componentes e mantém medidas preenchidas',()=>{
  editor.carregar(null)
  const primeira=todos(raiz.children[0]),nome=primeira.find(x=>x.tag==='input'),medidas=primeira.find(x=>x.tag==='textarea')
  nome.value='BLAZER';medidas.value='Manga 60 cm';assert.equal(nome.required,false)
  editor.adicionar();const segunda=todos(raiz.children[1]);segunda.find(x=>x.tag==='input').value='VESTIDO';segunda.find(x=>x.tag==='textarea').value='90 cm'
  assert.equal(nome.required,true);assert.deepEqual(editor.dados().map(p=>[p.nome,p.medidas]),[['BLAZER','Manga 60 cm'],['VESTIDO','90 cm']])
  const ids=todos(raiz).filter(e=>e.id).map(e=>e.id);assert.equal(new Set(ids).size,ids.length)
})
test('remoção pede confirmação; fotos existentes permanecem separadas por peça',async()=>{
  editor.carregar({id:10,versao:2,pecas:[{id:20,nome:'BLAZER',medidas:'60 cm',tem_foto:true},{id:21,nome:'VESTIDO',medidas:'90 cm',tem_foto:true}]})
  const fotos=todos(raiz).filter(x=>x.tag==='img');assert.match(fotos[0].src,/10\/pecas\/20\/foto/);assert.match(fotos[1].src,/10\/pecas\/21\/foto/)
  const removerFoto=todos(raiz.children[0]).find(x=>x.textContent==='Excluir foto');removerFoto.eventos.click()
  assert.equal(editor.dados()[0].remover_foto,true);assert.equal(editor.dados()[1].remover_foto,false)
  const remover=todos(raiz.children[1]).find(x=>x.tag==='button');confirmar=false;await remover.eventos.click();assert.equal(editor.dados().length,2)
  confirmar=true;await remover.eventos.click();assert.equal(editor.dados().length,1);assert.equal(editor.dados()[0].nome,'BLAZER')
})
test('consulta mostra os dois componentes com medidas e risco próprios, usando texto seguro',()=>{
  ficha.renderizarFichaManual(raiz,{id:4,produto:'CONJUNTO FEMININO',versao:3,atualizado_em:'2026-12-02',pecas:[{id:8,nome:'BLAZER',medidas:'<b>60 cm</b>',tem_foto:true},{id:9,nome:'VESTIDO',medidas:'90 cm',tem_foto:true}]})
  assert.deepEqual(todos(raiz).filter(x=>x.tag==='h3').map(x=>x.textContent),['BLAZER','VESTIDO'])
  assert.ok(todos(raiz).some(x=>x.textContent==='<b>60 cm</b>'))
  assert.deepEqual(todos(raiz).filter(x=>x.tag==='img').map(x=>x.src),['/manuais-corte/4/pecas/8/foto?v=3','/manuais-corte/4/pecas/9/foto?v=3'])
})
test('impressão inclui todas as peças e aguarda todas as fotos antes de liberar',()=>{
  const doc={head:elemento(),body:elemento(),documentElement:{},createElement:elemento}
  globalThis.window={open:()=>({document:doc,print(){}})}
  ficha.imprimirFichaManual({id:4,produto:'CONJUNTO FEMININO',versao:3,atualizado_em:'2026-12-02',pecas:[{id:8,nome:'BLAZER',medidas:'60 cm',tem_foto:true},{id:9,nome:'VESTIDO',medidas:'90 cm',tem_foto:true}]})
  assert.deepEqual(todos(doc.body).filter(x=>x.tag==='h2').map(x=>x.textContent),['BLAZER','VESTIDO'])
  const botao=todos(doc.body).find(x=>x.tag==='button'),fotos=todos(doc.body).filter(x=>x.tag==='img')
  assert.equal(botao.disabled,true);fotos[0].onload();assert.equal(botao.disabled,true);fotos[1].onerror();assert.equal(botao.disabled,false);assert.match(botao.textContent,/disponíveis/)
})
test('resultado aparece abaixo das peças na consulta e na impressão, com sua própria foto',()=>{
  const m={id:4,produto:'CONJUNTO',versao:3,atualizado_em:'2026-12-02',resultado:'1 blazer + 1 vestido\nConferir a cor.',tem_foto_resultado:true,pecas:[{id:8,nome:'BLAZER',medidas:'60 cm'},{id:9,nome:'VESTIDO',medidas:'90 cm'}]}
  ficha.renderizarFichaManual(raiz,m)
  assert.deepEqual(todos(raiz).filter(e=>e.tag==='h3').map(e=>e.textContent),['BLAZER','VESTIDO','Resultado do corte'])
  assert.ok(todos(raiz).some(e=>e.textContent===m.resultado));assert.equal(todos(raiz).find(e=>e.tag==='img').src,'/manuais-corte/4/resultado/foto?v=3')
  const doc={head:elemento(),body:elemento(),documentElement:{},createElement:elemento};globalThis.window={open:()=>({document:doc,print(){}})}
  ficha.imprimirFichaManual(m)
  assert.deepEqual(todos(doc.body).filter(e=>e.tag==='h2').map(e=>e.textContent),['BLAZER','VESTIDO','Resultado do corte'])
  const b=todos(doc.body).find(e=>e.tag==='button');assert.equal(b.disabled,true);todos(doc.body).find(e=>e.tag==='img').onload();assert.equal(b.disabled,false)
})
test('editor do resultado preserva a foto existente e permite removê-la sem mexer nas peças',async()=>{
  for(const id of ['fotoResultadoManualEditor','resultadoManual'])controles[id]=elemento()
  globalThis.__resultadoDeps={urlFotoResultadoManual:ficha.urlFotoResultadoManual,criarEditorFotos:fotoEditor.criarEditorFotos}
  const source=fs.readFileSync('src/public/js/pages/manuais/resultado-editor.js','utf8').replace(/^import[^\n]*\n/gm,'')
  const modulo=await import(`data:text/javascript;base64,${Buffer.from('const {urlFotoResultadoManual,criarEditorFotos}=globalThis.__resultadoDeps;\n'+source).toString('base64')}#${++seq}`)
  const resultado=modulo.criarEditorResultado({erro:m=>erros.push(m)})
  resultado.carregar({id:4,versao:3,resultado:'Conferir a cor.',tem_foto_resultado:true,foto_resultado_legendas:['Resultado completo','','']})
  assert.deepEqual(resultado.dados().foto_resultado_legendas,['Resultado completo','','']);assert.equal(resultado.dados().resultado,'Conferir a cor.');assert.equal(resultado.dados().foto_resultado,null);assert.equal(resultado.dados().remover_foto_resultado,false)
  const foto=todos(controles.fotoResultadoManualEditor).find(e=>e.tag==='img')
  assert.equal(foto.hidden,false);assert.equal(foto.src,'/manuais-corte/4/resultado/foto?v=3&posicao=1')
  todos(controles.fotoResultadoManualEditor).find(e=>e.textContent==='Excluir foto').eventos.click();assert.equal(resultado.dados().remover_foto_resultado,true);assert.equal(foto.hidden,true)
  resultado.carregar(null);assert.equal(resultado.dados().resultado,'');assert.equal(todos(controles.fotoResultadoManualEditor).find(e=>e.textContent==='Excluir foto').hidden,true)
})
test('ao tirar duas fotos, só a última captura substitui a cadastrada, mesmo terminando primeiro',async()=>{
  const pendentes=[];const campo=fotoEditor.criarEditorFoto(raiz,{urlInicial:'/foto-salva',erro:m=>erros.push(m),preparar:file=>new Promise(resolve=>pendentes.push({file,resolve}))})
  const entradas=todos(raiz).filter(e=>e.tag==='input'),previa=todos(raiz).find(e=>e.tag==='img')
  assert.equal(entradas[1].capture,'environment')
  entradas[0].files=[{name:'primeira.jpg'}];const primeira=entradas[0].eventos.change();assert.throws(()=>campo.dados(),/Aguarde/);assert.equal(previa.src,'/foto-salva')
  entradas[1].files=[{name:'ultima.jpg'}];const ultima=entradas[1].eventos.change()
  pendentes[1].resolve({foto:{tipo:'image/jpeg',base64:'VUxUSU1B'},url:'data:ultima',ajustada:true});await ultima
  pendentes[0].resolve({foto:{tipo:'image/jpeg',base64:'UFJJTUVJUkE='},url:'data:primeira',ajustada:false});await primeira
  assert.equal(campo.dados().foto.base64,'VUxUSU1B');assert.equal(campo.dados().remover_foto,false);assert.equal(previa.src,'data:ultima')
  assert.ok(todos(raiz).some(e=>e.textContent.includes('ajustado automaticamente')))
})
test('falha ou cancelamento da seleção mantém a foto anterior e permite desfazer exclusão',async()=>{
  const campo=fotoEditor.criarEditorFoto(raiz,{urlInicial:'/foto-salva',erro:m=>erros.push(m),preparar:async()=>{throw new Error('Imagem inválida')}})
  const entrada=todos(raiz).find(e=>e.tag==='input'),previa=todos(raiz).find(e=>e.tag==='img')
  entrada.files=[];await entrada.eventos.change();assert.equal(previa.src,'/foto-salva')
  entrada.files=[{name:'falha.jpg'}];await entrada.eventos.change();assert.equal(previa.src,'/foto-salva');assert.equal(campo.dados().foto,null);assert.ok(erros.includes('Imagem inválida'))
  todos(raiz).find(e=>e.textContent==='Excluir foto').eventos.click();assert.equal(campo.dados().remover_foto,true);assert.equal(previa.hidden,true)
  todos(raiz).find(e=>e.textContent==='Desfazer').eventos.click();assert.equal(campo.dados().remover_foto,false);assert.equal(previa.src,'/foto-salva')
})
test('excluir durante o preparo invalida a captura pendente e não ressuscita a foto',async()=>{
  let resolver;const campo=fotoEditor.criarEditorFoto(raiz,{urlInicial:'/foto-salva',erro(){},preparar:()=>new Promise(r=>{resolver=r})})
  const entrada=todos(raiz).find(e=>e.tag==='input');entrada.files=[{name:'camera.jpg'}];const captura=entrada.eventos.change()
  todos(raiz).find(e=>e.textContent==='Excluir foto').eventos.click()
  resolver({foto:{tipo:'image/jpeg',base64:'QQ=='},url:'data:nova'});await captura
  assert.equal(campo.dados().foto,null);assert.equal(campo.dados().remover_foto,true);assert.equal(todos(raiz).find(e=>e.tag==='img').hidden,true)
})

test('tres fotos por bloco: adiciona ate o limite e remove somente a selecionada',()=>{
  const e=fotoEditor.criarEditorFotos(raiz,{urlsIniciais:['/foto1','/foto2','/foto3'],erro(){}})
  assert.equal(todos(raiz).filter(x=>x.tag==='img').length,3)
  assert.equal(todos(raiz).find(x=>x.textContent==='+ Adicionar foto').hidden,true)
  todos(raiz).filter(x=>x.textContent==='Excluir foto')[1].eventos.click()
  assert.equal(e.dados().remover_foto,false);assert.equal(e.dados().remover_foto_2,true);assert.equal(e.dados().remover_foto_3,false)
  e.destruir();raiz.replaceChildren()
  fotoEditor.criarEditorFotos(raiz,{erro(){}})
  const adicionar=todos(raiz).find(x=>x.textContent==='+ Adicionar foto')
  assert.equal(todos(raiz).filter(x=>x.tag==='img').length,1)
  adicionar.eventos.click();adicionar.eventos.click();adicionar.eventos.click()
  assert.equal(todos(raiz).filter(x=>x.tag==='img').length,3);assert.equal(adicionar.hidden,true)
})
test('consulta e impressao incluem tres fotos da peca e tres do resultado',()=>{
  const m={id:7,produto:'CONJUNTO',versao:2,atualizado_em:'2026-12-07',tem_foto_resultado:true,fotos_resultado_posicoes:[1,2,3],pecas:[{id:8,nome:'BLAZER',medidas:'60 cm',tem_foto:true,fotos_posicoes:[1,2,3]}]}
  ficha.renderizarFichaManual(raiz,m)
  const urls=todos(raiz).filter(x=>x.tag==='img').map(x=>x.src)
  assert.equal(urls.length,6);assert.equal(new Set(urls).size,6);assert.ok(urls.some(u=>u.includes('posicao=3')))
  const doc={head:elemento(),body:elemento(),documentElement:{},createElement:elemento};globalThis.window={open:()=>({document:doc,print(){}})}
  ficha.imprimirFichaManual(m)
  const fotos=todos(doc.body).filter(x=>x.tag==='img'),botao=todos(doc.body).find(x=>x.tag==='button')
  assert.equal(fotos.length,6);for(const f of fotos.slice(0,5))f.onload();assert.equal(botao.disabled,true);fotos[5].onload();assert.equal(botao.disabled,false)
})

test('legendas ficam ligadas a sua foto na edicao, consulta e impressao',()=>{
  const e=fotoEditor.criarEditorFotos(raiz,{urlsIniciais:['/foto1','/foto2','/foto3'],legendasIniciais:['Frente','Verso','Detalhe'],erro(){}})
  const entradas=todos(raiz).filter(x=>x.tag==='input'&&x.type==='text');assert.equal(entradas.length,3);assert.equal(entradas[1].value,'Verso');assert.equal(entradas[0].maxLength,200)
  entradas[1].value='Verso revisado';assert.deepEqual(e.dados().foto_legendas,['Frente','Verso revisado','Detalhe']);e.destruir()
  const m={id:7,produto:'CONJUNTO',versao:2,atualizado_em:'2026-12-07',tem_foto_resultado:true,fotos_resultado_posicoes:[2],foto_resultado_legendas:['','Resultado final',''],pecas:[{id:8,nome:'BLAZER',medidas:'60 cm',tem_foto:true,fotos_posicoes:[1,3],foto_legendas:['Frente <b>literal</b>','','Detalhe da manga']}]}
  ficha.renderizarFichaManual(raiz,m)
  assert.deepEqual(todos(raiz).filter(x=>x.className==='manual-foto-legenda').map(x=>x.textContent),['Frente <b>literal</b>','Detalhe da manga','Resultado final'])
  assert.deepEqual(todos(raiz).filter(x=>x.tag==='img').map(x=>x.alt),['Frente <b>literal</b>','Detalhe da manga','Resultado final'])
  const doc={head:elemento(),body:elemento(),documentElement:{},createElement:elemento};globalThis.window={open:()=>({document:doc,print(){}})}
  ficha.imprimirFichaManual(m)
  for(const legenda of ['Frente <b>literal</b>','Detalhe da manga','Resultado final'])assert.ok(todos(doc.body).some(x=>x.tag==='p'&&x.textContent===legenda))
})
