import {apiGet,apiPost} from '../../core/api.js'
import {mostrarToast} from '../../core/ui.js'
import {confirmarAcao} from '../../core/confirmacao.js'
import {inicializarControleMesas} from './mesas.js'

let configuracao=null,trabalho=null,botao=null,legenda=null,dialog=null,enviando=false
const el=id=>document.getElementById(id)
const criar=(tag,texto)=>{const e=document.createElement(tag);if(texto)e.textContent=texto;return e}
function agoraBrasilia(){
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(p=>[p.type,p.value]))
  return {data:`${p.year}-${p.month}-${p.day}`,hora:`${p.hour}:${p.minute}`}
}
async function comecar(corte){
  if(enviando||document.querySelector('dialog[open]'))return
  enviando=true
  try{
    const dados=await apiGet(`/cortes/${corte.numero}/trabalhos`)
    const t=dados.trabalhos.find(t=>t.atividade==='RISCO')
    if(!t)throw new Error('Não há preparação de risco aberta neste corte. Atualize as mesas.')
    const campos=['horaFim','folhaParouInput','modeloItem','metragemItem','quantidadeItem']
    if(campos.some(id=>el(id)?.value&&!el(id)?.readOnly)&&!await confirmarAcao('Começar o corte e atualizar este lançamento? Confira os campos em preenchimento antes de continuar.',{titulo:'Começar corte',confirmar:'Continuar'}))return
    const agora=agoraBrasilia();el('riscoCorteData').value=agora.data;el('riscoCorteHora').value=agora.hora
    el('riscoCorteContexto').textContent=`Corte ${corte.numero} · ${t.mesa} · ${t.operador}. O risco começou em ${t.data.split('-').reverse().join('/')} às ${t.hora_inicio}.`
    el('riscoCorteErro').textContent=''
    await new Promise(resolve=>{
      const form=el('formComecarCorte'),salvar=el('confirmarComecarCorte')
      el('cancelarComecarCorte').onclick=()=>{if(!salvar.disabled)dialog.close()}
      dialog.oncancel=e=>{if(salvar.disabled)e.preventDefault()}
      dialog.onclose=resolve
      form.onsubmit=async e=>{
        e.preventDefault();if(salvar.disabled||!form.reportValidity())return
        salvar.disabled=true
        try{
          await apiPost(`/cortes/${corte.numero}/trabalhos/${t.id}/comecar-corte`,{versao:t.versao,data:el('riscoCorteData').value,hora_inicio:el('riscoCorteHora').value})
          dialog.close();await configuracao.aoIniciar(String(corte.numero))
          mostrarToast('Tempo de risco registrado. O corte começou no horário informado.','sucesso','Corte iniciado')
        }catch(e){el('riscoCorteErro').textContent=e.message}
        finally{salvar.disabled=false}
      }
      dialog.showModal()
    })
  }catch(e){mostrarToast(e.message,'atencao','Começar corte')}
  finally{enviando=false}
}

export function atualizarEtapaTrabalho(t,confirmado=false){
  if(!configuracao)return
  trabalho=t
  const risco=t?.atividade==='RISCO'
  legenda.textContent=t?(risco?'✏️ Preparação do risco · pode concluir o turno sem aumentar a folha.':'✂️ Corte · informe as folhas cortadas ao concluir o turno.') : ''
  legenda.hidden=!risco;botao.hidden=!risco
  const folha=el('folhaParouInput'),status=el('statusProducao'),secao=el('secaoProducao')
  secao.dataset.atividade=confirmado&&risco?'RISCO':'CORTE'
  folha.readOnly=!!(confirmado&&risco)
  for(const opcao of status.options)if(opcao.value==='FINALIZADO')opcao.disabled=!!(confirmado&&risco)
  if(confirmado&&risco){folha.value=String(t.folha_inicio??0);status.value='EM PRODUÇÃO'}
  const salvar=el('salvarProducao');if(salvar)salvar.textContent=confirmado&&risco?'Concluir turno de risco':'Salvar produção'
  const titulo=secao.querySelector?.('h2'),ajuda=secao.querySelector?.('.section-help')
  if(titulo)titulo.textContent=confirmado?(risco?'Concluir turno de risco':'Concluir produção do turno'):'Registrar produção do turno'
  if(ajuda)ajuda.textContent=confirmado?'Confira o início registrado e preencha o término abaixo.':'Assuma o corte para registrar o início do trabalho.'
}

export function inicializarRiscoUI(config){
  configuracao=config
  const grupo=criar('div');grupo.className='form-group'
  const rotulo=criar('label','O que vai iniciar?');rotulo.htmlFor='assumirAtividade'
  const select=criar('select');select.id='assumirAtividade'
  for(const [v,n] of [['CORTE','Cortar — o risco já está pronto'],['RISCO','Preparar risco']]){const o=criar('option',n);o.value=v;select.append(o)}
  grupo.append(rotulo,select);el('assumirOperador').closest('.form-group').before(grupo)
  legenda=criar('p');legenda.className='atividade-trabalho';legenda.hidden=true
  botao=criar('button','Começar corte');botao.type='button';botao.className='btn-secondary';botao.hidden=true
  botao.addEventListener('click',()=>{if(trabalho)comecar({numero:trabalho.numero_corte})})
  el('painelTrabalhos').prepend(legenda,botao)
  dialog=criar('dialog');dialog.className='confirmacao-dialog';dialog.setAttribute('aria-labelledby','tituloComecarCorte')
  dialog.innerHTML=`<form id="formComecarCorte"><h2 id="tituloComecarCorte">Começar corte</h2><p id="riscoCorteContexto"></p><p class="small-help">Confira o horário real. Ao confirmar, o risco termina e o corte começa, mantendo operador e turno.</p><div class="inicio-real-grid"><div class="form-group"><label for="riscoCorteData">Data real</label><input id="riscoCorteData" type="date" required></div><div class="form-group"><label for="riscoCorteHora">Hora real</label><input id="riscoCorteHora" type="time" required></div></div><p id="riscoCorteErro" role="status"></p><div class="confirmacao-acoes"><button id="cancelarComecarCorte" type="button" class="btn-secondary">Cancelar</button><button id="confirmarComecarCorte" type="submit">Confirmar início do corte</button></div></form>`
  document.body.append(dialog)
  inicializarControleMesas({comecarCorte:comecar})
}
