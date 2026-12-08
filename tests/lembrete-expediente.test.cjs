const {test}=require('node:test'),assert=require('node:assert/strict')
require.cache[require.resolve('../dist/database-pg')]={exports:{__esModule:true,default:{}}}
const {janelasExpediente,obterLembretesExpediente}=require('../dist/services/lembrete-expediente')

test('segunda a quinta: lembrete 15 minutos antes de cada saída, no horário de Brasília',()=>{
  for(const dia of ['07','08','09','10']){
    assert.equal(janelasExpediente(new Date(`2026-12-${dia}T18:44:59Z`)).length,0)
    const primeiro=janelasExpediente(new Date(`2026-12-${dia}T18:45:00Z`))[0]
    assert.equal(primeiro.equipe,'06:00');assert.equal(primeiro.horario,'16:00')
    assert.equal(primeiro.inicio_em,`2026-12-${dia}T18:45:00.000Z`);assert.equal(primeiro.fim_em,`2026-12-${dia}T19:00:00.000Z`)
    assert.equal(janelasExpediente(new Date(`2026-12-${dia}T19:00:00Z`)).length,0)
    const segundo=janelasExpediente(new Date(`2026-12-${dia}T20:15:59.500Z`))[0]
    assert.equal(segundo.equipe,'07:30');assert.equal(segundo.horario,'17:30');assert.equal(segundo.inicio_em,`2026-12-${dia}T20:15:00.000Z`)
    assert.equal(janelasExpediente(new Date(`2026-12-${dia}T20:30:00Z`)).length,0)
    assert.notEqual(primeiro.id,segundo.id)
  }
})
test('sexta antecipa uma hora; sábado e domingo não emitem lembretes',()=>{
  assert.equal(janelasExpediente(new Date('2026-12-11T17:44:59Z')).length,0)
  assert.equal(janelasExpediente(new Date('2026-12-11T17:45:00Z'))[0].horario,'15:00')
  assert.equal(janelasExpediente(new Date('2026-12-11T19:15:00Z'))[0].horario,'16:30')
  assert.equal(janelasExpediente(new Date('2026-12-11T18:45:00Z')).length,0)
  for(const dia of ['12','13'])assert.equal(janelasExpediente(new Date(`2026-12-${dia}T18:45:00Z`)).length,0)
})
test('consulta pendências somente na janela e não emite aviso quando não há trabalho aberto',async()=>{
  let chamadas=0
  const consulta={query:async()=>{chamadas++;return {rows:[]}}}
  assert.deepEqual(await obterLembretesExpediente(new Date('2026-12-08T15:00:00Z'),true,consulta),[]);assert.equal(chamadas,0)
  assert.deepEqual(await obterLembretesExpediente(new Date('2026-12-08T18:45:00Z'),true,consulta),[]);assert.equal(chamadas,1)
  consulta.query=async(_sql,parametros)=>{assert.equal(parametros[0],'2026-12-08');return {rows:[{id:1,numero_corte:962,mesa:'MESA 1',operador:'ANA',data:'2026-12-07'}]}}
  const aviso=(await obterLembretesExpediente(new Date('2026-12-08T18:45:00Z'),false,consulta))[0]
  assert.equal(aviso.tipo,'expediente');assert.equal(aviso.som,false);assert.equal(aviso.trabalhos[0].numero_corte,962)
})
