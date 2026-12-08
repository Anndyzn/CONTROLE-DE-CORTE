const {test}=require('node:test'),assert=require('node:assert/strict')
const {atividadeTrabalho,validarLancamentoAtividade}=require('../dist/services/atividade-trabalho')
test('atividade mantém compatibilidade com trabalhos antigos e valida escolhas',()=>{
  assert.equal(atividadeTrabalho(),'CORTE');assert.equal(atividadeTrabalho('RISCO'),'RISCO')
  for(const v of [null,'risco','',1])assert.throws(()=>atividadeTrabalho(v),e=>e.status===400)
})
test('risco não aumenta folhas nem finaliza corte, mas aceita turno sem folhas',()=>{
  const base={folha_inicio:0,folha_parou:0,status:'EM PRODUÇÃO'}
  assert.doesNotThrow(()=>validarLancamentoAtividade('RISCO',base))
  assert.doesNotThrow(()=>validarLancamentoAtividade('RISCO',{...base,folha_inicio:25,folha_parou:25}))
  assert.throws(()=>validarLancamentoAtividade('RISCO',{...base,folha_parou:1}),e=>e.status===400)
  assert.throws(()=>validarLancamentoAtividade('RISCO',{...base,status:'FINALIZADO'}),e=>e.status===400)
  assert.doesNotThrow(()=>validarLancamentoAtividade('CORTE',{...base,folha_parou:25,status:'FINALIZADO'}))
})
