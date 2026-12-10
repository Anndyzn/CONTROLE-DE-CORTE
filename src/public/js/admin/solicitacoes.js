import {apiGet, apiPut} from '../core/api.js'
import {criarResumoPedido} from '../core/solicitacoes-correcao.js'
const el = id => document.getElementById(id)
const texto = (tag, valor) => {const e=document.createElement(tag);e.textContent=valor;return e}
export function inicializarSolicitacoesAdmin() {
  let sequencia=0
  const respostas=new Map()
  async function carregar() {
    const seq=++sequencia;el('estadoPedidosAdmin').textContent='Carregando pedidos…'
    el('listaPedidosAdmin').inert=true
    try {
      const query = new URLSearchParams({status:el('statusPedidosAdmin').value,numero:el('numeroPedidosAdmin').value})
      const dados=await apiGet('/admin/solicitacoes-correcao?'+query)
      if(seq!==sequencia)return
      el('abaPedidosAdmin').textContent=`Pedidos${dados.pendentes ? ` (${dados.pendentes})` : ''}`
      el('listaPedidosAdmin').replaceChildren()
      for(const pedido of dados.pedidos) {
        const card=criarResumoPedido(pedido),topo=texto('div','');topo.className='correcao-topo'
        topo.append(texto('strong',`Corte ${pedido.numero_corte} · ${pedido.produto}`))
        const abrir=texto('button','Abrir corte para corrigir');abrir.type='button';abrir.className='btn-secondary'
        abrir.addEventListener('click',()=>{el('abaCorrecoesAdmin').click();el('numeroCorteAdmin').value=pedido.numero_corte;el('buscarCorteAdmin').click();el('numeroCorteAdmin').scrollIntoView({block:'center',behavior:'smooth'})})
        topo.append(abrir);card.prepend(topo)
        card.append(texto('small',new Date(pedido.criado_em).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})))
        if(pedido.status==='PENDENTE') {
          const detalhes=texto('details',''),form=texto('form',''),retorno=texto('textarea',''),salvar=texto('button','Concluir pedido'),estado=texto('p',''),label=texto('label','O que foi feito?')
          detalhes.append(texto('summary','Responder e concluir'))
          retorno.id=`respostaPedido${pedido.id}`;label.htmlFor=retorno.id;retorno.required=true;retorno.minLength=3;retorno.maxLength=1000;retorno.rows=2;retorno.placeholder='Descreva a correção ou explique por que ela não foi necessária.'
          const rascunho=respostas.get(String(pedido.id))
          if(rascunho?.versao===pedido.versao)retorno.value=rascunho.texto
          retorno.addEventListener('input',()=>respostas.set(String(pedido.id),{versao:pedido.versao,texto:retorno.value}))
          estado.setAttribute('role','status');salvar.type='submit';form.append(label,retorno,salvar,estado);detalhes.append(form);card.append(detalhes)
          let enviando=false
          form.addEventListener('submit',async e=>{
            e.preventDefault();if(enviando || !form.reportValidity())return
            enviando=true;salvar.disabled=true;retorno.readOnly=true;estado.textContent='Salvando resposta…'
            try {await apiPut(`/admin/solicitacoes-correcao/${pedido.id}/atender`,{versao:pedido.versao,retorno:retorno.value});document.dispatchEvent(new Event('correcao-enviada'));respostas.delete(String(pedido.id));await carregar()}
            catch(e){estado.textContent=e.message+' A resposta foi mantida.'}
            finally{enviando=false;salvar.disabled=false;retorno.readOnly=false}
          })
        }
        el('listaPedidosAdmin').append(card)
      }
      el('estadoPedidosAdmin').textContent=dados.tem_mais?'Mostrando 100 pedidos. Filtre pelo número do corte para localizar os demais.':dados.pedidos.length?`${dados.pedidos.length} pedido(s). Concluir registra a resposta; a correção deve ser feita na aba Correções.`:'Nenhum pedido neste filtro.'
    } catch(e){if(seq===sequencia)el('estadoPedidosAdmin').textContent=e.message}
    finally{if(seq===sequencia)el('listaPedidosAdmin').inert=false}
  }
  el('formPedidosAdmin').addEventListener('submit',e=>{e.preventDefault();carregar()})
  el('abaPedidosAdmin').addEventListener('click',carregar)
  // Atualiza o contador ao abrir o Admin, sem adicionar blocos à Home.
  carregar()
}
