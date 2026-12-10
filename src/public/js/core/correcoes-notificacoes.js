import {apiGet,apiPut} from './api.js'
import {definirCarregamento} from './ui.js'

const texto=(tag,valor,classe)=>{const e=document.createElement(tag);e.textContent=valor;if(classe)e.className=classe;return e}
const formatarData=valor=>{
  if(!valor)return ''
  const data=new Date(valor)
  return Number.isNaN(data.getTime())?'':new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZone:'America/Sao_Paulo'}).format(data)
}
export function inicializarCentralCorrecoes(){
  const admin=document.documentElement.dataset.perfil==='admin'
  if(!['equipe','admin'].includes(document.documentElement.dataset.perfil)||document.getElementById('abrirCentralCorrecoes'))return
  const topo=document.querySelector('.header-actions')||document.querySelector('.app-header')
  if(!topo)return
  const abrir=texto('button','', 'correcoes-atalho'),badge=texto('span','','correcoes-contador')
  abrir.id='abrirCentralCorrecoes';abrir.type='button';abrir.setAttribute('aria-haspopup','dialog');badge.hidden=true
  abrir.append(texto('span','Correções'),badge);topo.append(abrir)
  const dialog=document.createElement('dialog');dialog.className='correcao-dialog central-correcoes-dialog';dialog.setAttribute('aria-labelledby','tituloCentralCorrecoes')
  dialog.innerHTML=`<div class="correcao-topo"><div><h2 id="tituloCentralCorrecoes">Correções</h2><p>Pedidos da equipe e respostas do administrador.</p></div><button id="fecharCentralCorrecoes" type="button" class="btn-secondary">Fechar</button></div>
    <p id="ajudaCentralCorrecoes" class="central-correcoes-ajuda">Marcar como visto retira o destaque para toda a equipe. A resposta continua no histórico.</p>
    <div class="central-correcoes-filtros" role="group" aria-label="Filtrar correções"><button id="correcoesNovas" type="button" aria-pressed="true">Respostas novas</button><button id="correcoesPendentes" type="button" aria-pressed="false">Pendentes</button><button id="correcoesHistorico" type="button" aria-pressed="false">Histórico</button></div>
    <div class="central-correcoes-estado"><p id="estadoCentralCorrecoes" role="status" aria-live="polite"></p><button id="atualizarCentralCorrecoes" type="button" class="inicio-link">Atualizar</button></div>
    <div id="listaCentralCorrecoes" class="central-correcoes-lista"></div><button id="maisCentralCorrecoes" type="button" class="btn-secondary" hidden>Carregar anteriores</button>`
  document.body.append(dialog)
  const el=id=>dialog.querySelector('#'+id)
  if(admin)el('ajudaCentralCorrecoes').textContent='Acompanhe os pedidos e as respostas. Atenda os pedidos na área Admin.'
  let resumo={nao_vistas:0,pendentes:0},contando=false,seqResumo=0,ultimaConsulta=0,filtro='novas',cursor=null,carregando=false,seqLista=0
  function exibirResumo(){
    const quantidade=admin?resumo.pendentes:resumo.nao_vistas
    badge.textContent=String(quantidade);badge.hidden=!quantidade
    abrir.setAttribute('aria-label',`Correções: ${resumo.nao_vistas} resposta(s) não vistas e ${resumo.pendentes} pedido(s) pendentes`)
    abrir.title=admin?(resumo.pendentes?'Há pedidos da equipe para atender':'Consultar pedidos e respostas'):resumo.nao_vistas?'Há respostas do administrador para consultar':'Consultar pedidos e respostas'
    el('correcoesNovas').textContent=`Respostas novas${resumo.nao_vistas?` (${resumo.nao_vistas})`:''}`
    el('correcoesPendentes').textContent=`Pendentes${resumo.pendentes?` (${resumo.pendentes})`:''}`
  }
  async function carregarResumo(forcar=false){
    if(document.visibilityState==='hidden'||(!forcar&&(contando||Date.now()-ultimaConsulta<5000)))return
    const seq=++seqResumo;contando=true;ultimaConsulta=Date.now()
    try{const dados=await apiGet('/solicitacoes-correcao/resumo');if(seq!==seqResumo)return;resumo=dados;exibirResumo()}
    catch{abrir.title='Não foi possível atualizar as correções. Clique para tentar novamente.'}
    finally{if(seq===seqResumo)contando=false}
  }
  function renderizar(pedido){
    const pendente=pedido.status==='PENDENTE',nova=!pendente&&!pedido.visto_em
    const card=document.createElement('article');card.className='central-correcao'+(nova?' central-correcao-nova':'')
    const cabecalho=texto('header','','central-correcao-topo'),identificacao=texto('div','','central-correcao-identificacao')
    identificacao.append(texto('span',`Corte ${pedido.numero_corte}`,'central-correcao-numero'),texto('h3',pedido.produto))
    const situacao=texto('span',pendente?'Aguardando':nova?'Nova resposta':'Atendida','central-correcao-status'+(pendente?' central-correcao-status-pendente':''))
    cabecalho.append(identificacao,situacao);card.append(cabecalho)
    function mensagem(titulo,conteudo,data,resposta=false){
      const bloco=texto('div','','central-correcao-mensagem'+(resposta?' central-correcao-resposta':'')),meta=texto('div','','central-correcao-meta')
      meta.append(texto('strong',titulo))
      const horario=formatarData(data)
      if(horario){const quando=texto('time',horario);quando.setAttribute('datetime',new Date(data).toISOString());meta.append(quando)}
      bloco.append(meta,texto('p',conteudo));card.append(bloco)
    }
    mensagem(`Pedido de ${pedido.solicitante||'Equipe'}`,pedido.descricao,pedido.criado_em)
    if(!pendente)mensagem('Resposta do administrador',pedido.retorno||'Solicitação atendida.',pedido.atendido_em,true)
    const rodape=texto('footer','','central-correcao-rodape');card.append(rodape)
    if(pendente&&admin){
      const atender=texto('a','Abrir corte para corrigir →','central-correcao-atender');atender.href=`admin.html?corte=${encodeURIComponent(pedido.numero_corte)}`
      atender.addEventListener('click',e=>{
        const aba=document.getElementById('abaCorrecoesAdmin'),numero=document.getElementById('numeroCorteAdmin'),buscar=document.getElementById('buscarCorteAdmin')
        if(aba&&numero&&buscar){e.preventDefault();dialog.close();aba.click();numero.value=pedido.numero_corte;buscar.click();numero.scrollIntoView({block:'center',behavior:'smooth'})}
      });rodape.append(atender)
    }
    else if(pendente)rodape.append(texto('span','Você receberá a resposta aqui.','central-correcao-situacao'))
    else if(pedido.visto_em)rodape.append(texto('span','Visto pela equipe','central-correcao-vista'))
    else if(admin)rodape.append(texto('span','Aguardando leitura da equipe.','central-correcao-situacao'))
    else{
      const visto=texto('button','Marcar como visto','btn-secondary'),estado=texto('p','','central-correcao-situacao');visto.type='button';estado.setAttribute('role','status')
      visto.addEventListener('click',async()=>{
        if(visto.disabled)return
        definirCarregamento(visto,true,'Marcar como visto','Marcando...');estado.textContent=''
        try{
          await apiPut(`/solicitacoes-correcao/${pedido.id}/visto`,{versao:pedido.versao})
          visto.remove();card.classList.remove('central-correcao-nova');situacao.textContent='Atendida';rodape.append(texto('span','Visto pela equipe','central-correcao-vista'))
          await carregarResumo(true)
        }catch(e){estado.textContent=e.message||'Não foi possível marcar. Tente novamente.'}
        finally{definirCarregamento(visto,false,'Marcar como visto')}
      })
      rodape.append(texto('span','Resposta disponível para toda a equipe.','central-correcao-situacao'),visto);card.append(estado)
    }
    return card
  }
  async function carregarLista(mais=false){
    if(!dialog.open||(mais&&carregando))return
    const seq=++seqLista;carregando=true
    el('estadoCentralCorrecoes').textContent='Carregando correções...';el('maisCentralCorrecoes').disabled=true
    try{
      const dados=await apiGet(`/solicitacoes-correcao/caixa?filtro=${filtro}${mais&&cursor?`&antes=${cursor}`:''}`)
      if(seq!==seqLista||!dialog.open)return
      if(!mais)el('listaCentralCorrecoes').replaceChildren()
      dados.pedidos.forEach(p=>el('listaCentralCorrecoes').append(renderizar(p)))
      cursor=dados.proximo_cursor
      el('maisCentralCorrecoes').hidden=!cursor
      el('estadoCentralCorrecoes').textContent=el('listaCentralCorrecoes').children.length?'':filtro==='novas'?'Nenhuma resposta nova.':filtro==='pendentes'?'Nenhum pedido pendente.':'Nenhum pedido registrado.'
    }catch(e){if(seq===seqLista&&dialog.open)el('estadoCentralCorrecoes').textContent='Não foi possível carregar. Clique em Atualizar para tentar novamente.'}
    finally{if(seq===seqLista){carregando=false;el('maisCentralCorrecoes').disabled=false}}
  }
  function selecionar(valor){
    if(valor!==filtro){el('listaCentralCorrecoes').replaceChildren();el('maisCentralCorrecoes').hidden=true}
    filtro=valor;cursor=null
    for(const [id,v] of [['correcoesNovas','novas'],['correcoesPendentes','pendentes'],['correcoesHistorico','historico']])el(id).setAttribute('aria-pressed',String(valor===v))
    carregarLista()
  }
  abrir.addEventListener('click',async()=>{
    if(dialog.open||document.querySelector('dialog[open]'))return
    el('listaCentralCorrecoes').replaceChildren();el('maisCentralCorrecoes').hidden=true
    dialog.showModal();el('estadoCentralCorrecoes').textContent='Carregando correções...'
    await carregarResumo(true)
    if(dialog.open)selecionar(admin?(resumo.pendentes?'pendentes':'historico'):resumo.nao_vistas?'novas':resumo.pendentes?'pendentes':'historico')
  })
  el('fecharCentralCorrecoes').addEventListener('click',()=>dialog.close())
  dialog.addEventListener('close',()=>{++seqLista;carregando=false})
  for(const [id,v] of [['correcoesNovas','novas'],['correcoesPendentes','pendentes'],['correcoesHistorico','historico']])el(id).addEventListener('click',()=>selecionar(v))
  el('maisCentralCorrecoes').addEventListener('click',()=>carregarLista(true))
  el('atualizarCentralCorrecoes').addEventListener('click',()=>{carregarResumo(true);carregarLista()})
  document.addEventListener('correcao-enviada',()=>carregarResumo(true))
  document.addEventListener('visibilitychange',()=>carregarResumo())
  window.addEventListener('focus',()=>carregarResumo())
  setInterval(()=>carregarResumo(),30000)
  carregarResumo(true)
}
