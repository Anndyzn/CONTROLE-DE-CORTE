import {apiGet,apiPut,apiPost,apiDelete} from '../core/api.js'
import {confirmarAcao} from '../core/confirmacao.js'
import {liberarSomAvisos,tocarSomAviso} from '../core/avisos-som.js'
const el=id=>document.getElementById(id)
const texto=(tag,valor)=>{const e=document.createElement(tag);if(valor)e.textContent=valor;return e}
export function inicializarAvisosAdmin(){
  let versao=null,carregando=false,salvando=false,enviando=false,sujo=false,chave=crypto.randomUUID(),seqHistorico=0
  const alterar=()=>{sujo=true}
  function horario(valor=''){
    const linha=texto('div');linha.className='aviso-horario'
    const campo=texto('input');campo.type='time';campo.value=valor;campo.required=true;campo.setAttribute('aria-label','Horário do aviso, em Brasília')
    const remover=texto('button','Remover');remover.type='button';remover.className='inicio-link'
    remover.addEventListener('click',()=>{if(salvando)return;linha.remove();alterar()});linha.append(campo,remover);el('horariosAvisosAdmin').append(linha)
  }
  function preencher(c){
    versao=c.versao;el('ativarAvisosAdmin').checked=c.ativo;el('somAvisosAdmin').checked=c.som;el('diasAvisosAdmin').value=c.dias_uteis?'uteis':'todos'
    el('tituloAvisosAdmin').value=c.titulo;el('descricaoAvisosAdmin').value=c.descricao
    el('horariosAvisosAdmin').replaceChildren();c.horarios.forEach(horario);sujo=false
  }
  function renderizarHistorico(avisos){
    el('listaAvisosAdmin').replaceChildren()
    if(!avisos.length)el('listaAvisosAdmin').append(texto('p','Nenhum aviso avulso enviado ou agendado.'))
    const data=d=>new Date(d).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})
    for(const aviso of avisos){
      const card=texto('article');card.className='aviso-admin-registro'
      const topo=texto('div');topo.className='correcao-topo';topo.append(texto('strong',aviso.titulo),texto('span',aviso.status))
      card.append(topo,texto('p',aviso.mensagem),texto('small',`${data(aviso.inicio_em)} até ${data(aviso.fim_em)} · Brasília`))
      if(['AGENDADO','ATIVO'].includes(aviso.status)){
        const cancelar=texto('button','Cancelar aviso');cancelar.type='button';cancelar.className='inicio-link inicio-link-perigo'
        cancelar.addEventListener('click',async()=>{
          if(cancelar.disabled||!await confirmarAcao('Cancelar este aviso para que ele deixe de aparecer nos computadores?',{titulo:'Cancelar aviso',confirmar:'Cancelar aviso'}))return
          cancelar.disabled=true
          try{await apiDelete('/admin/avisos/'+aviso.id);window.dispatchEvent(new Event('avisos-atualizados'));await carregarHistorico()}
          catch(e){el('estadoEnvioAviso').textContent=e.message;cancelar.disabled=false}
        });card.append(cancelar)
      }
      el('listaAvisosAdmin').append(card)
    }
  }
  async function carregarHistorico(){
    const seq=++seqHistorico
    try{const d=await apiGet('/admin/avisos');if(seq===seqHistorico)renderizarHistorico(d.avisos)}catch(e){el('estadoEnvioAviso').textContent=e.message}
  }
  async function carregarConfiguracao(){
    if(carregando||salvando)return
    if(sujo&&!await confirmarAcao('Descartar as alterações ainda não salvas dos lembretes?',{titulo:'Recarregar avisos',confirmar:'Recarregar'}))return
    carregando=true;el('camposConfigAvisos').disabled=true;el('estadoConfigAvisos').textContent='Carregando configuração…';el('salvarAvisosAdmin').disabled=true
    try{const d=await apiGet('/admin/avisos');preencher(d.configuracao);renderizarHistorico(d.avisos);el('estadoConfigAvisos').textContent='Horários de Brasília. Cada lembrete fica disponível por até 1 hora.'}
    catch(e){el('estadoConfigAvisos').textContent=e.message}
    finally{carregando=false;el('camposConfigAvisos').disabled=false;el('salvarAvisosAdmin').disabled=versao===null}
  }
  el('formConfigAvisos').addEventListener('input',alterar)
  el('adicionarHorarioAviso').addEventListener('click',()=>{if(el('horariosAvisosAdmin').children.length>=10)return;horario();alterar()})
  el('recarregarConfigAvisos').addEventListener('click',carregarConfiguracao)
  el('formConfigAvisos').addEventListener('submit',async e=>{
    e.preventDefault();if(salvando||versao===null||!el('formConfigAvisos').reportValidity())return
    const body={versao,ativo:el('ativarAvisosAdmin').checked,som:el('somAvisosAdmin').checked,dias_uteis:el('diasAvisosAdmin').value==='uteis',titulo:el('tituloAvisosAdmin').value,descricao:el('descricaoAvisosAdmin').value,horarios:[...el('horariosAvisosAdmin').querySelectorAll('input')].map(e=>e.value)}
    salvando=true;el('camposConfigAvisos').disabled=true;el('salvarAvisosAdmin').disabled=true;el('estadoConfigAvisos').textContent='Salvando…'
    try{const d=await apiPut('/admin/avisos/configuracao',body);preencher(d.configuracao);el('estadoConfigAvisos').textContent='Configuração salva para todos os computadores.';window.dispatchEvent(new Event('avisos-atualizados'))}
    catch(e){el('estadoConfigAvisos').textContent=e.message+' Os campos foram mantidos.'}
    finally{salvando=false;el('camposConfigAvisos').disabled=false;el('salvarAvisosAdmin').disabled=false}
  })
  const agendar=()=>{const ativo=el('modoEnvioAviso').value==='agendar';el('grupoAgendamentoAviso').hidden=!ativo;el('dataEnvioAviso').required=ativo}
  el('modoEnvioAviso').addEventListener('change',agendar);agendar()
  el('formEnviarAviso').addEventListener('input',()=>{chave=crypto.randomUUID()})
  el('formEnviarAviso').addEventListener('change',()=>{chave=crypto.randomUUID()})
  el('formEnviarAviso').addEventListener('submit',async e=>{
    e.preventDefault();if(enviando||!el('formEnviarAviso').reportValidity())return
    const body={chave_envio:chave,titulo:el('tituloEnvioAviso').value,mensagem:el('mensagemEnvioAviso').value,duracao:Number(el('duracaoEnvioAviso').value),agendamento:el('modoEnvioAviso').value==='agendar'?el('dataEnvioAviso').value:null}
    if(!await confirmarAcao(body.agendamento?'Agendar este aviso para os computadores do sistema?':'Enviar este aviso agora para os computadores do sistema?',{titulo:body.agendamento?'Agendar aviso':'Enviar aviso',confirmar:body.agendamento?'Agendar':'Enviar agora'}))return
    if(enviando)return
    enviando=true;el('camposEnviarAviso').disabled=true;el('enviarAvisoAdmin').disabled=true;el('estadoEnvioAviso').textContent='Salvando aviso…'
    try{
      await apiPost('/admin/avisos',body);el('formEnviarAviso').reset();chave=crypto.randomUUID();agendar()
      el('estadoEnvioAviso').textContent=body.agendamento?'Aviso agendado em horário de Brasília.':'Aviso enviado. Com o sistema aberto, os demais computadores recebem em até 15 segundos.'
      window.dispatchEvent(new Event('avisos-atualizados'));await carregarHistorico()
    }catch(e){el('estadoEnvioAviso').textContent=e.message+' Sua mensagem foi mantida para tentar novamente.'}
    finally{enviando=false;el('camposEnviarAviso').disabled=false;el('enviarAvisoAdmin').disabled=false}
  })
  el('testarSomAvisos').addEventListener('click',async()=>{el('estadoSomAvisos').textContent=await liberarSomAvisos()&&tocarSomAviso()?'Som testado somente neste computador.':'Não foi possível tocar. Confira o volume e a permissão de áudio do navegador.'})
  el('atualizarHistoricoAvisos').addEventListener('click',carregarHistorico)
  el('abaAvisosAdmin').addEventListener('click',()=>{if(versao===null)carregarConfiguracao();else carregarHistorico()})
  carregarConfiguracao()
}
