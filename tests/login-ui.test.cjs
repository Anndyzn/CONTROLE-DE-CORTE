const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
function ambiente({status=200,bloquearStorage=false,rede=false,pendente=true}={}) {
  const elementos={},pedidos=[],destinos=[]
  for(const id of ['formLogin','senhaLogin','entrarLogin','erroLogin','usuarioLogin','mostrarSenhaLogin','formPrimeiroAcesso','abrirPrimeiroAcesso','estadoPrimeiroAcesso','erroPrimeiroAcesso','salvarPrimeiroAcesso','voltarLogin','codigoAtivacaoEquipe','novaSenhaEquipe','confirmarSenhaEquipe'])elementos[id]={value:'',type:id==='senhaLogin'?'password':'text',disabled:false,hidden:true,listeners:{},addEventListener(n,f){this.listeners[n]=f},setAttribute(n,v){this[n]=v},reportValidity(){return true},reset(){},focus(){this.focou=true}}
  elementos.usuarioLogin.value=' equipe ';elementos.senhaLogin.value='Senha compartilhada 2026!'
  const valores=new Map([['controle-corte.acesso','producao:admin'],['consulta-cortes-v1','filtro antigo']])
  const contexto={document:{getElementById:id=>elementos[id]},location:{replace:p=>destinos.push(p)},sessionStorage:{getItem:k=>{if(bloquearStorage)throw Error();return valores.get(k)},setItem:(k,v)=>{if(bloquearStorage)throw Error();valores.set(k,v)},removeItem:k=>valores.delete(k)},fetch:async(url,config)=>{pedidos.push({url,...config});if(rede)throw Error('Sem conexão');if(url==='/auth/primeiro-acesso'&&!config)return {ok:true,json:async()=>({pendente})};return {ok:status===200,json:async()=>status===200?{login:'equipe',perfil:'equipe',ambiente:'producao'}:{erro:status===429?'Muitas tentativas. Aguarde.':'Usuário ou senha incorretos.'}}}}
  vm.runInNewContext(fs.readFileSync('src/public/js/core/login.js','utf8'),contexto)
  return {elementos,pedidos,destinos,valores,enviar:()=>elementos.formLogin.listeners.submit({preventDefault(){}})}
}
test('login mantém senha fora da URL, limpa filtro de outra conta e oferece mostrar/ocultar',async()=>{
  const a=ambiente();a.elementos.mostrarSenhaLogin.listeners.click();assert.equal(a.elementos.senhaLogin.type,'text')
  a.elementos.mostrarSenhaLogin.listeners.click();assert.equal(a.elementos.senhaLogin.type,'password')
  await a.enviar();assert.equal(a.pedidos[0].url,'/auth/entrar');assert.equal(JSON.parse(a.pedidos[0].body).login,'equipe');assert.deepEqual(a.destinos,['/index.html']);assert.equal(a.valores.has('consulta-cortes-v1'),false)
})

test('primeiro acesso cria a senha compartilhada e volta ao login sem expor o código',async()=>{
  const a=ambiente(),el=a.elementos
  await el.abrirPrimeiroAcesso.listeners.click();assert.equal(el.formLogin.hidden,true);assert.equal(el.formPrimeiroAcesso.hidden,false)
  el.codigoAtivacaoEquipe.value='Codigo entregue pelo admin';el.novaSenhaEquipe.value='Senha escolhida equipe!';el.confirmarSenhaEquipe.value='outra'
  await el.formPrimeiroAcesso.listeners.submit({preventDefault(){}});assert.equal(el.erroPrimeiroAcesso.hidden,false);assert.equal(a.pedidos.length,1)
  el.confirmarSenhaEquipe.value=el.novaSenhaEquipe.value
  await el.formPrimeiroAcesso.listeners.submit({preventDefault(){}})
  assert.equal(a.pedidos[1].url,'/auth/primeiro-acesso');assert.equal(a.pedidos[1].method,'POST');assert.equal(JSON.parse(a.pedidos[1].body).codigo,'Codigo entregue pelo admin')
  assert.equal(el.formPrimeiroAcesso.hidden,true);assert.equal(el.formLogin.hidden,false);assert.equal(el.usuarioLogin.value,'equipe');assert.match(el.estadoPrimeiroAcesso.textContent,/Senha compartilhada criada/);assert.deepEqual(a.destinos,[])
})
test('primeiro acesso indisponível orienta a usar a senha existente',async()=>{
  const a=ambiente({pendente:false});await a.elementos.abrirPrimeiroAcesso.listeners.click()
  assert.equal(a.elementos.formPrimeiroAcesso.hidden,true);assert.match(a.elementos.estadoPrimeiroAcesso.textContent,/já criou a senha/)
})
test('login funciona com storage bloqueado e erros mantêm campos sem entrar',async()=>{
  const bloqueado=ambiente({bloquearStorage:true});await bloqueado.enviar();assert.deepEqual(bloqueado.destinos,['/index.html'])
  for(const config of [{status:401},{status:429},{rede:true}]){
    const a=ambiente(config);await a.enviar();assert.deepEqual(a.destinos,[]);assert.equal(a.elementos.erroLogin.hidden,false);assert.equal(a.elementos.entrarLogin.disabled,false);assert.equal(a.elementos.senhaLogin.value,'Senha compartilhada 2026!')
  }
})
