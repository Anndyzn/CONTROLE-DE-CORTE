const {test}=require('node:test'),assert=require('node:assert/strict')
const {criarHashSenha,conferirSenha}=require('../dist/services/senhas')
const {configurarAmbiente}=require('../dist/ambiente')
const {carregarCredenciais}=require('../dist/services/autenticacao')
const {podeAcessar,origemValida}=require('../dist/http-acesso')

test('senhas: salt exclusivo, verificação, tamanho e configuração sem senha aberta',async()=>{
  const a=await criarHashSenha('Uma senha forte 2026!'),b=await criarHashSenha('Outra senha forte 2026!'),c=await criarHashSenha('Senha de teste 2026!')
  assert.equal(await conferirSenha('Uma senha forte 2026!',a),true)
  assert.equal(await conferirSenha('senha incorreta',a),false)
  assert.equal(await conferirSenha({},a),false)
  assert.equal(await conferirSenha('a'.repeat(201),a),false)
  assert.notEqual(a,await criarHashSenha('Uma senha forte 2026!'))
  await assert.rejects(criarHashSenha('curta'))
  await assert.rejects(criarHashSenha(' '.repeat(6)))
  const seis = await criarHashSenha('654321')
  assert.equal(await conferirSenha('654321',seis),true)
  const config={admin:a,equipe:b,teste:c}
  assert.deepEqual(carregarCredenciais({AUTH_CREDENTIALS:JSON.stringify(config)}),config)
  const primeiro={...config,equipe:{ativacao:b}}
  assert.deepEqual(carregarCredenciais({AUTH_CREDENTIALS:JSON.stringify(primeiro)}),primeiro)
  assert.throws(()=>carregarCredenciais({AUTH_CREDENTIALS:JSON.stringify({...config,equipe:{ativacao:'codigo aberto'}})}))
  assert.throws(()=>carregarCredenciais({AUTH_CREDENTIALS:'{"admin":"senha aberta"}'}))
})
test('permissões: equipe mantém operação, admin concentra correções e alterações desconhecidas são negadas',()=>{
  const permitidos=[['POST','/cortes/1/trabalhos/1/comecar-corte'],['POST','/manuais-corte'],['PUT','/manuais-corte/1'],['POST','/manuais-corte/1/duplicar'],['POST','/cortes'],['POST','/producao'],['POST','/itens-corte'],['POST','/itens-corte/lote'],['POST','/cortes/1/trabalhos'],['POST','/cortes/1/finalizar-itens'],['PUT','/sankhya/itens/1/lancamento'],['POST','/sankhya/itens/1/replicar'],['GET','/nomenclaturas/sugestoes'],['GET','/manuais-corte/1/foto'],['POST','/tecidos-defeitos'],['POST','/tecidos-defeitos/resolver-lote'],['PUT','/tecidos-defeitos/1/situacao'],['DELETE','/tecidos-defeitos/1']]
  for(const [m,p] of permitidos)assert.equal(podeAcessar('equipe',m,p),true,`${m} ${p}`)
  assert.equal(podeAcessar('equipe','POST','/solicitacoes-correcao'),true)
  assert.equal(podeAcessar('equipe','PUT','/solicitacoes-correcao/1/visto'),true)
  assert.equal(podeAcessar('equipe','PUT','/solicitacoes-correcao/1'),false)
  assert.equal(podeAcessar('equipe','PUT','/cortes/1/trabalhos/1/horario'),true)
  assert.equal(podeAcessar('equipe','PUT','/admin/solicitacoes-correcao/1/atender'),false)
  const restritos=[['GET','/admin.html'],['GET','/historico-admin'],['GET','/admin/nomenclaturas'],['POST','/admin/nomenclaturas/aplicar'],['PUT','/cortes/1/produto'],['POST','/cortes/1/reabrir-itens'],['DELETE','/cortes/1'],['PUT','/producao/1'],['DELETE','/producao/1'],['PUT','/itens-corte/1'],['DELETE','/itens-corte/1'],['PUT','/cortes/1/trabalhos/1'],['DELETE','/cortes/1/trabalhos/1'],['PUT','/sankhya/nomenclaturas'],['PUT','/sankhya/correspondencias'],['DELETE','/manuais-corte/1'],['POST','/rota-futura']]
  for(const [m,p] of restritos){assert.equal(podeAcessar('equipe',m,p),false,`${m} ${p}`);assert.equal(podeAcessar('admin',m,p),true)}
  for(const p of ['/HISTORICO-ADMIN','/ADMIN/NOMENCLATURAS/','/%68istorico-admin','/%61dmin.html'])assert.equal(podeAcessar('equipe','GET',p),false)
})
test('ambiente de testes exige banco diferente e configuração explícita',()=>{
  const prod='postgresql://usuario:senha@real.example:5432/postgres'
  assert.throws(()=>configurarAmbiente({APP_ENV:'teste',DATABASE_URL:prod}))
  assert.throws(()=>configurarAmbiente({APP_ENV:'teste',DATABASE_URL:prod,TEST_DATABASE_URL:'postgres://outro:outra@real.example/postgres'}))
  assert.throws(()=>configurarAmbiente({APP_ENV:'invalido',DATABASE_URL:prod}))
  const t=configurarAmbiente({APP_ENV:'teste',DATABASE_URL:prod,TEST_DATABASE_URL:'postgres://teste:senha@127.0.0.1:5434/corte_teste'})
  assert.equal(t.ambiente,'teste');assert.equal(t.ssl,false)
})
test('proteção de origem recusa outro site, outra porta e ausência de Origin',()=>{
  const req=(origin,site)=>({protocol:'https',get:k=>({origin,host:'sistema.example','sec-fetch-site':site}[k])})
  assert.equal(origemValida(req('https://sistema.example','same-origin')),true)
  assert.equal(origemValida(req('https://outro.example','cross-site')),false)
  assert.equal(origemValida(req('https://sistema.example:8443','same-origin')),false)
  assert.equal(origemValida(req(undefined)),false)
  assert.equal(origemValida(req('https://sistema.example','same-site')),false)
})
