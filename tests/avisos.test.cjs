const {test}=require('node:test'),assert=require('node:assert/strict')
// Validadores puros: o pool não é carregado e nenhum dado real é acessado.
require.cache[require.resolve('../dist/database-pg')]={exports:{__esModule:true,default:{}}}
const {validarConfiguracaoAvisos,validarAvisoAvulso}=require('../dist/services/avisos')
const config=()=>({ativo:true,som:true,dias_uteis:true,versao:0,titulo:'Bom dia, equipe!',descricao:'Assuma sua mesa.',horarios:['07:30','06:00']})
test('avisos recorrentes validam horários, dias, frase e versão sem aceitar configuração ambígua',()=>{
  assert.deepEqual(validarConfiguracaoAvisos(config()).horarios,['06:00','07:30'])
  for(const extra of [{horarios:[]},{horarios:['06:00','06:00']},{horarios:['24:00']},{horarios:['6:00']},{horarios:['06:60']},{versao:-1},{som:'sim'},{dias_uteis:1},{titulo:'a'},{titulo:'a'.repeat(5001)}])assert.throws(()=>validarConfiguracaoAvisos({...config(),...extra}),e=>e.status===400)
  assert.equal(validarConfiguracaoAvisos({...config(),titulo:'a'.repeat(5000),descricao:'b'.repeat(5000)}).titulo.length,5000)
  assert.throws(()=>validarConfiguracaoAvisos({...config(),descricao:'b'.repeat(5001)}),e=>e.status===400)
  assert.equal(validarConfiguracaoAvisos({...config(),ativo:false,horarios:[]}).ativo,false)
})
test('aviso avulso exige mensagem, duração e data real de calendário; texto é mantido literal',()=>{
  const d={chave_envio:'00112233-4455-4677-8899-aabbccddeeff',titulo:'Atenção',mensagem:'<script>texto literal</script>',duracao:60,agendamento:null}
  assert.equal(validarAvisoAvulso(d).mensagem,d.mensagem)
  assert.equal(validarAvisoAvulso({...d,mensagem:'a'.repeat(5000)}).mensagem.length,5000)
  assert.throws(()=>validarAvisoAvulso({...d,mensagem:'a'.repeat(5001)}),e=>e.status===400)
  assert.equal(validarAvisoAvulso({...d,agendamento:'2026-12-03T12:30'}).agendamento,'2026-12-03T12:30')
  for(const extra of [{duracao:0},{duracao:999},{chave_envio:'invalido'},{mensagem:''},{agendamento:'2026-02-30T12:00'},{agendamento:'2026-12-03T24:00'},{agendamento:'2026-12-03'}])assert.throws(()=>validarAvisoAvulso({...d,...extra}),e=>e.status===400)
})
