import {ErroRegra} from './corte-bloqueado'

export function atividadeTrabalho(v:unknown='CORTE') {
  if(v!=='RISCO'&&v!=='CORTE')throw new ErroRegra(400,'Escolha Preparar risco ou Cortar.')
  return v
}
export function validarLancamentoAtividade(atividade:string,dados:any) {
  if(atividade!=='RISCO')return
  if(Number(dados.folha_inicio)!==Number(dados.folha_parou))throw new ErroRegra(400,'Na preparação do risco, mantenha a folha inicial. Use Começar corte antes de registrar folhas cortadas.')
  if(dados.status==='FINALIZADO')throw new ErroRegra(400,'Concluir o risco não finaliza o corte. Mantenha Em produção e comece a cortar quando o risco estiver pronto.')
}
