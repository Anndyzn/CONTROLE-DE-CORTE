import {apiGet} from '../../core/api.js'
import {renderizarFichaManual,imprimirFichaManual} from '../manuais/ficha.js'

export function inicializarManualCorte(){
  const el=id=>document.getElementById(id),dialog=el('manualDoCorte')
  let pedido=0,ficha=null,origem=''
  const produto=()=>el('produto').textContent.trim()
  const estado=t=>{el('estadoManualCorte').textContent=t}
  async function carregar(id){
    const seq=++pedido;ficha=null;el('conteudoManualCorte').replaceChildren();el('imprimirManualCorte').disabled=true;estado('Carregando ficha…')
    try{const d=await apiGet('/manuais-corte/'+id);if(seq!==pedido||!dialog.open)return;ficha=d.manual;renderizarFichaManual(el('conteudoManualCorte'),ficha);estado('');el('imprimirManualCorte').disabled=false}
    catch(e){if(seq===pedido)estado(e.message)}
  }
  el('verManualCorte').addEventListener('click',async()=>{
    origem=produto();const seq=++pedido;ficha=null
    el('tituloManualCorte').textContent=origem;el('conteudoManualCorte').replaceChildren();el('variacaoManualCorte').replaceChildren();el('variacaoManualCorteLinha').hidden=true;el('imprimirManualCorte').disabled=true
    el('gerenciarManualCorte').href='manuais.html?produto='+encodeURIComponent(origem)
    estado('Buscando manuais deste produto…');dialog.showModal()
    try{
      const d=await apiGet('/manuais-corte?produto='+encodeURIComponent(origem))
      if(seq!==pedido||!dialog.open)return
      if(!d.manuais.length){estado('Este produto ainda não tem manual. Cadastre a ficha em “Gerenciar manuais”.');return}
      for(const m of d.manuais){const o=document.createElement('option');o.value=m.id;o.textContent=m.variacao||'Padrão';el('variacaoManualCorte').append(o)}
      el('variacaoManualCorteLinha').hidden=d.manuais.length<2;await carregar(d.manuais[0].id)
    }catch(e){if(seq===pedido)estado(e.message)}
  })
  el('variacaoManualCorte').addEventListener('change',()=>carregar(el('variacaoManualCorte').value))
  el('fecharManualCorte').addEventListener('click',()=>dialog.close())
  dialog.addEventListener('close',()=>{pedido++;ficha=null})
  el('imprimirManualCorte').addEventListener('click',()=>{if(ficha&&!imprimirFichaManual(ficha))estado('Permita abrir a nova janela para imprimir.')})
  new MutationObserver(()=>{if(dialog.open&&(produto()!==origem||el('corteSelecionado').hidden))dialog.close()}).observe(el('corteSelecionado'),{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']})
}
