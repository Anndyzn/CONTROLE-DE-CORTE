const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
test('rodapé de acesso aguarda os módulos do layout e identifica o banco de testes',()=>{
  const eventos={},windowEventos={},nodes=[],rodape={replaceChildren(...filhos){this.filhos=filhos}},container={prepend(e){this.aviso=e}}
  let montado=false
  const document={readyState:'interactive',documentElement:{dataset:{perfil:'equipe',login:'teste',ambiente:'teste'}},body:{prepend(e){nodes.push(e)}},
    getElementById:()=>null,
    querySelector:s=>s==='.sidebar-rodape'?(montado?rodape:null):s==='body > .container'?container:null,
    createElement:tag=>({tag,filhos:[],setAttribute(){},append(...f){this.filhos.push(...f)},addEventListener(n,f){this[n]=f}}),
    addEventListener(n,f){eventos[n]=f}}
  vm.runInNewContext(fs.readFileSync('src/public/js/core/acesso.js','utf8'),{document,window:{addEventListener(n,f){windowEventos[n]=f}}})
  assert.equal(rodape.filhos,undefined);assert.equal(typeof eventos.DOMContentLoaded,'function')
  montado=true;eventos.DOMContentLoaded()
  assert.equal(rodape.filhos[0].textContent,'Teste');assert.equal(rodape.filhos[1].textContent,'Sair');assert.match(container.aviso.textContent,/AMBIENTE DE TESTES/)
})
