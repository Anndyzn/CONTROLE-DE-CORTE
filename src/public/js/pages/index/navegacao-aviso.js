import {confirmarAcao} from '../../core/confirmacao.js'
import {salvarRascunhoGrupo} from './rascunho.js'

export async function abrirCortePeloAviso(numero,buscarCorte){
  const el=id=>document.getElementById(id)
  if(el('numeroCorteSelecionado')?.textContent.trim()===String(numero)){
    el('secaoProducao')?.scrollIntoView({behavior:'smooth',block:'start'})
    return
  }
  const grupos={producao:['horaFim','folhaParouInput','statusProducao'],item:['modeloItem','corItem','corOutra','metragemItem','quantidadeItem']}
  const preenchidos=Object.entries(grupos).filter(([,campos])=>campos.some(id=>el(id)?.value?.trim()))
  if(preenchidos.length){
    if(!await confirmarAcao('Há campos em preenchimento. Deseja abrir outro corte?',{titulo:'Trocar de corte',confirmar:'Abrir corte'}))return
    for(const [grupo] of preenchidos)salvarRascunhoGrupo(grupo)
  }
  await buscarCorte(numero)
}
