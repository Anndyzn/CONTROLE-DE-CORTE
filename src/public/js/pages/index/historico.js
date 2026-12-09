import {formatarData,calcularDuracao} from '../../utils/formatters.js'
import {apiGet} from '../../core/api.js'

const el=id=>document.getElementById(id)
const numeroAtual=()=>el('numeroCorteSelecionado')?.textContent.trim()
let contexto='',geracao=0,cursor=null,ocupado=false,repetirMais=false

export async function carregarHistorico(numero,{aindaAtual=()=>true,forcar=false,mais=false}={}){
  numero=String(numero)
  if(numero!==numeroAtual())return
  const tabela=el('historicoCorte'),conteudo=el('conteudoHistorico'),estado=el('estadoHistorico'),botao=el('maisHistoricoCorte'),vazio=el('historicoVazio')
  if(!tabela||!conteudo)return
  if(contexto!==numero){contexto=numero;cursor=null;++geracao;ocupado=false;tabela.innerHTML='';if(vazio)vazio.style.display='none';if(botao)botao.hidden=true}
  // Chamadas de atualização mantêm o painel fechado sem consultar o histórico.
  if(!forcar&&conteudo.style.display==='none')return
  if(mais&&ocupado)return
  const seq=++geracao
  ocupado=true;repetirMais=mais
  if(vazio)vazio.style.display='none'
  if(estado)estado.textContent=mais?'Carregando anteriores...':'Carregando histórico...'
  if(botao)botao.disabled=true
  try{
    const resposta=await apiGet(`/producao/${numero}?limite=30${mais&&cursor?`&antes=${cursor}`:''}`)
    if(seq!==geracao||numero!==numeroAtual()||!aindaAtual())return
    const registros=resposta.registros
    if(!mais)tabela.innerHTML=''
    for(const item of registros){
      const linha=document.createElement('tr')
      const valores=[formatarData(item.data),item.turno,item.operador,item.hora_inicio??'-',item.hora_fim??'-',calcularDuracao(item.hora_inicio,item.hora_fim),item.folha_inicio,item.folha_parou,item.status_atividade??(item.atividade==='RISCO'?'RISCO EM ANDAMENTO':item.status)]
      valores.forEach((valor,i)=>{
        const td=document.createElement('td');td.textContent=String(valor??'')
        if(i===1){const atividade=document.createElement('small');atividade.className='historico-atividade';atividade.textContent=item.atividade==='RISCO'?'Preparação do risco':'Corte';td.append(atividade)}
        linha.append(td)
      })
      tabela.appendChild(linha)
    }
    cursor=resposta.proximo_cursor
    if(vazio)vazio.style.display=!mais&&!registros.length?'block':'none'
    if(estado)estado.textContent=tabela.children.length?`${tabela.children.length} lançamento(s) · mais recentes primeiro.`:''
    if(botao){botao.hidden=!cursor;botao.textContent='Carregar anteriores'}
  }catch(e){
    if(seq!==geracao||numero!==numeroAtual()||!aindaAtual())return
    if(estado)estado.textContent='Não foi possível carregar o histórico. Tente novamente.'
    if(botao){botao.hidden=false;botao.textContent='Tentar novamente'}
  }finally{if(seq===geracao){ocupado=false;if(botao)botao.disabled=false}}
}

export function inicializarHistoricoUI(){
  const botao=el('alternarHistorico'),conteudo=el('conteudoHistorico')
  if(!botao||!conteudo)return
  botao.addEventListener('click',()=>{
    const abrir=conteudo.style.display==='none'
    conteudo.style.display=abrir?'block':'none'
    botao.textContent=abrir?'Ocultar histórico':'Mostrar histórico'
    botao.setAttribute('aria-expanded',String(abrir))
    if(!abrir){if(el('historicoVazio'))el('historicoVazio').style.display='none';return}
    carregarHistorico(numeroAtual(),{forcar:true})
  })
  el('maisHistoricoCorte')?.addEventListener('click',()=>carregarHistorico(numeroAtual(),{forcar:true,mais:el('maisHistoricoCorte').textContent==='Tentar novamente'?repetirMais:true}))
}
