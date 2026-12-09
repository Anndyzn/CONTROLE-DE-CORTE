let inicializado=false,trabalho=null,legenda=null,grupoPronto=null
const el=id=>document.getElementById(id)
const criar=(tag,texto)=>{const e=document.createElement(tag);if(texto)e.textContent=texto;return e}

export function atualizarEtapaTrabalho(t,confirmado=false){
  if(!inicializado)return
  const mudou=String(trabalho?.id)!==String(t?.id)||trabalho?.atividade!==t?.atividade
  trabalho=t
  const risco=confirmado&&t?.atividade==='RISCO',secao=el('secaoProducao')
  secao.dataset.atividade=risco?'RISCO':'CORTE'
  legenda.textContent='Cada turno de preparação fica registrado em uma linha no histórico. Informe até que horas trabalhou e se o risco ficou pronto.'
  legenda.hidden=!risco;grupoPronto.hidden=!risco
  if(mudou)el('riscoPronto').value='NAO'
  const folha=el('folhaParouInput'),status=el('statusProducao')
  folha.readOnly=risco
  for(const opcao of status.options)if(opcao.value==='FINALIZADO')opcao.disabled=risco
  if(risco){folha.value=String(t.folha_inicio??0);status.value='EM PRODUÇÃO'}
  const salvar=el('salvarProducao');if(salvar&&salvar.dataset.carregando!=='1')salvar.textContent=risco?'Salvar turno de risco':'Salvar produção'
  const titulo=secao.querySelector?.('h2'),ajuda=secao.querySelector?.('.section-help')
  if(titulo)titulo.textContent=confirmado?(risco?'Registrar turno de risco':'Concluir produção do turno'):'Registrar produção do turno'
  if(ajuda)ajuda.textContent=confirmado?(risco?'Registre o trabalho deste turno, mesmo que o risco ainda não esteja pronto.':'O início já está registrado. Informe o término e as folhas cortadas.'):'Assuma o corte para registrar o início do trabalho.'
}

export function inicializarRiscoUI(){
  inicializado=true
  const grupo=criar('div');grupo.className='form-group'
  const rotulo=criar('label','O que vai iniciar?');rotulo.htmlFor='assumirAtividade'
  const select=criar('select');select.id='assumirAtividade'
  for(const [v,n] of [['CORTE','Risco já pronto — começar corte'],['RISCO','Iniciar risco']]){const o=criar('option',n);o.value=v;select.append(o)}
  grupo.append(rotulo,select);el('assumirOperador').closest('.form-group').before(grupo)
  legenda=criar('p');legenda.className='atividade-trabalho';legenda.hidden=true
  el('painelTrabalhos').append(legenda)
  grupoPronto=criar('div');grupoPronto.className='form-group risco-situacao';grupoPronto.hidden=true
  const label=criar('label','O risco ficou pronto?');label.htmlFor='riscoPronto'
  const pronto=criar('select');pronto.id='riscoPronto'
  for(const [v,n] of [['NAO','Não — continuar no próximo turno'],['SIM','Sim — começar o corte nesse horário']]){const o=criar('option',n);o.value=v;pronto.append(o)}
  pronto.value='NAO'
  const ajuda=criar('span','Se não ficou pronto, a próxima pessoa assume e continua o risco. Se ficou, o horário final passa a ser o início do corte.');ajuda.className='small-help'
  grupoPronto.append(label,pronto,ajuda)
  el('secaoProducao').querySelector('.producao-grid').append(grupoPronto)
}
