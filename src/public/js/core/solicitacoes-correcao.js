import {apiGet, apiPost} from './api.js'
import {inicializarCentralCorrecoes} from './correcoes-notificacoes.js'

export function criarResumoPedido(pedido) {
  const item = document.createElement('article');item.className = 'correcao-pedido'
  const titulo = document.createElement('strong'), descricao = document.createElement('p'), retorno = document.createElement('p')
  titulo.textContent = `${pedido.status === 'PENDENTE' ? 'Pendente' : 'Atendida'} · ${pedido.solicitante}`
  descricao.textContent = pedido.descricao
  item.append(titulo, descricao)
  if (pedido.retorno) {retorno.textContent = `Resposta do Admin: ${pedido.retorno}`;item.append(retorno)}
  return item
}
function iniciar() {
  if (document.documentElement.dataset.perfil !== 'equipe') return
  inicializarCentralCorrecoes()
  const home = document.querySelector('#corteSelecionado .manual-acoes-corte')
  const consulta = document.querySelector('.consulta-detalhe-topo')
  const destino = home || consulta
  if (!destino) return
  const botao = document.createElement('button');botao.type = 'button';botao.className = 'btn-secondary';botao.textContent = 'Solicitar correção'
  destino.append(botao)
  const dialog = document.createElement('dialog');dialog.className = 'correcao-dialog';dialog.setAttribute('aria-labelledby','tituloSolicitarCorrecao')
  dialog.innerHTML = `<div class="correcao-topo"><h2 id="tituloSolicitarCorrecao">Solicitar correção</h2><button type="button" id="fecharSolicitarCorrecao" class="btn-secondary">Fechar</button></div>
    <p id="contextoSolicitarCorrecao"></p><p class="small-help">Descreva o erro e como deve ficar. O Admin fará a correção; enviar o pedido não altera os dados do corte.</p>
    <form id="formSolicitarCorrecao"><label for="nomeSolicitarCorrecao">Seu nome</label><input id="nomeSolicitarCorrecao" required minlength="2" maxlength="100" autocomplete="name">
    <label for="descricaoSolicitarCorrecao">O que precisa ser corrigido?</label><textarea id="descricaoSolicitarCorrecao" required minlength="5" maxlength="1000" rows="4" placeholder="Ex.: no lançamento do dia 02, a folha final correta é 24."></textarea><button type="submit" id="enviarSolicitarCorrecao">Enviar pedido</button></form>
    <p id="estadoSolicitarCorrecao" role="status"></p><details><summary>Pedidos deste corte</summary><div id="listaSolicitarCorrecao"></div></details>`
  document.body.append(dialog)
  const el = id => dialog.querySelector('#'+id)
  let numero, chave, enviando = false, leitura = 0
  async function atualizar() {
    const seq = ++leitura
    const lista = el('listaSolicitarCorrecao');lista.textContent = 'Carregando pedidos…'
    try {
      const dados = await apiGet('/solicitacoes-correcao?numero='+numero)
      if (seq !== leitura || !dialog.open) return
      lista.replaceChildren(...dados.pedidos.slice(0,10).map(criarResumoPedido))
      if (!dados.pedidos.length) lista.textContent = 'Nenhum pedido registrado neste corte.'
      else if (dados.pedidos.length>10) {const p=document.createElement('p');p.textContent='Mostrando os 10 pedidos mais recentes.';lista.append(p)}
    } catch(e) {if(seq === leitura) lista.textContent = e.message}
  }
  botao.addEventListener('click', () => {
    const valor = home ? document.getElementById('numeroCorteSelecionado')?.textContent.trim() : document.getElementById('tituloDetalheConsulta')?.textContent.match(/^Corte (\d+)$/)?.[1]
    if (!/^[1-9]\d*$/.test(valor || '')) return
    numero = valor;chave = crypto.randomUUID();el('formSolicitarCorrecao').reset();el('formSolicitarCorrecao').hidden = false;el('estadoSolicitarCorrecao').textContent = ''
    el('contextoSolicitarCorrecao').textContent = `Corte ${numero}`;dialog.showModal();el('nomeSolicitarCorrecao').focus();atualizar()
  })
  el('fecharSolicitarCorrecao').addEventListener('click', () => {if(!enviando)dialog.close()})
  dialog.addEventListener('cancel', e => {if(enviando)e.preventDefault()})
  el('formSolicitarCorrecao').addEventListener('input', () => {chave = crypto.randomUUID()})
  el('formSolicitarCorrecao').addEventListener('submit', async e => {
    e.preventDefault();if(enviando || !el('formSolicitarCorrecao').reportValidity()) return
    enviando = true;el('enviarSolicitarCorrecao').disabled = true;el('estadoSolicitarCorrecao').textContent = 'Enviando…'
    for(const id of ['nomeSolicitarCorrecao','descricaoSolicitarCorrecao'])el(id).readOnly = true
    try {
      await apiPost('/solicitacoes-correcao',{numero_corte:numero,chave_envio:chave,solicitante:el('nomeSolicitarCorrecao').value,descricao:el('descricaoSolicitarCorrecao').value})
      document.dispatchEvent(new Event('correcao-enviada'))
      el('estadoSolicitarCorrecao').textContent = 'Pedido enviado ao Admin. Você pode acompanhar a resposta em Pedidos deste corte.';el('formSolicitarCorrecao').hidden = true
      await atualizar();dialog.querySelector('details').open = true
    } catch(e) {el('estadoSolicitarCorrecao').textContent = e.message+' Seus campos foram mantidos.'}
    finally {enviando = false;el('enviarSolicitarCorrecao').disabled = false;for(const id of ['nomeSolicitarCorrecao','descricaoSolicitarCorrecao'])el(id).readOnly = false}
  })
}
if(typeof document !== 'undefined') {
  if(document.readyState !== 'complete')document.addEventListener('DOMContentLoaded',iniciar,{once:true})
  else iniciar()
}
