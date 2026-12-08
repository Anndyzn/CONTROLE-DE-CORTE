import {apiGet,apiPost,apiPut,apiDelete} from '../../core/api.js'
import {confirmarAcao} from '../../core/confirmacao.js'
import {renderizarFichaManual,imprimirFichaManual} from './ficha.js'
import {criarEditorPecas} from './pecas-editor.js'
import {criarEditorResultado} from './resultado-editor.js'
import {criarCartaoManual} from './cartao.js'

const el=id=>document.getElementById(id)
let editando=null,atual=null,sujo=false,enviando=false,leitura=0,busca=0,sugestao=0,timer,chave=crypto.randomUUID()
let duplicando=null,chaveCopia='',copiando=false,acaoLista=0
const dialog=el('visualizarManual')
function erro(m){el('erroManual').textContent=m;el('erroManual').hidden=!m}
function aviso(m){el('estadoManuais').textContent=m}
function alterar(){sujo=true;chave=crypto.randomUUID()}
const pecas=criarEditorPecas(el('pecasManual'),{alterar,erro})
const resultado=criarEditorResultado({erro,alterar})
async function descartar(){return !sujo||await confirmarAcao('Descartar as alterações desta ficha?',{titulo:'Alterações pendentes',confirmar:'Descartar'})}
async function listar(){
  const seq=++busca;aviso('Carregando manuais…');el('listaManuais').setAttribute('aria-busy','true')
  try{
    const d=await apiGet('/manuais-corte?busca='+encodeURIComponent(el('buscaManual').value.trim()))
    if(seq!==busca)return
    el('listaManuais').replaceChildren()
    for(const m of d.manuais){
      el('listaManuais').append(criarCartaoManual(m,abrir,{
        editar:id=>acaoCartao(id,editar),duplicar:id=>acaoCartao(id,iniciarDuplicacao),arquivar:id=>acaoCartao(id,arquivar)
      }))
    }
    aviso(d.tem_mais?'Mostrando 100 fichas. Refine a busca.':d.manuais.length?`${d.manuais.length} ficha(s) encontrada(s).`:'Nenhum manual encontrado. Cadastre a primeira ficha em “Novo manual”.')
  }catch(e){if(seq===busca)aviso(e.message+' Tente buscar novamente.')}
  finally{if(seq===busca)el('listaManuais').setAttribute('aria-busy','false')}
}
async function abrir(id){
  acaoLista++
  const seq=++leitura;atual=null;el('conteudoManual').replaceChildren();el('acoesVisualizarManual').hidden=true;el('estadoVisualizarManual').textContent='Carregando ficha…'
  if(!dialog.open)dialog.showModal()
  try{const d=await apiGet('/manuais-corte/'+id);if(seq!==leitura||!dialog.open)return;atual=d.manual;el('tituloVisualizarManual').textContent=atual.produto;renderizarFichaManual(el('conteudoManual'),atual);el('estadoVisualizarManual').textContent='';el('acoesVisualizarManual').hidden=false}
  catch(e){if(seq===leitura)el('estadoVisualizarManual').textContent=e.message}
}
async function editar(m=null){
  const estavaAberto=dialog.open;if(estavaAberto)dialog.close()
  if(enviando||!await descartar()){if(estavaAberto)dialog.showModal();return}
  editando=m;chave=crypto.randomUUID();el('formManual').reset();erro('')
  for(const campo of ['produto','variacao'])el(campo+'Manual').value=m?.[campo]||''
  if(!m)el('produtoManual').value=new URLSearchParams(location.search).get('produto')||''
  el('tituloEditorManual').textContent=m?'Editar manual':'Novo manual';pecas.carregar(m);resultado.carregar(m)
  el('editorManual').hidden=false;sujo=false;dialog.close();el('editorManual').scrollIntoView({behavior:'smooth',block:'start'});el('produtoManual').focus()
}
el('buscaManuais').addEventListener('submit',e=>{e.preventDefault();listar()})
el('novoManual').addEventListener('click',()=>{acaoLista++;editar()})
el('cancelarManual').addEventListener('click',async()=>{if(!enviando&&await descartar()){el('editorManual').hidden=true;sujo=false}})
el('formManual').addEventListener('input',alterar)
el('adicionarPecaManual').addEventListener('click',()=>{if(!enviando)pecas.adicionar()})
el('produtoManual').addEventListener('input',()=>{
  clearTimeout(timer);const seq=++sugestao,termo=el('produtoManual').value.trim()
  if(termo.length<2){el('nomesProdutosManual').replaceChildren();return}
  timer=setTimeout(async()=>{try{const d=await apiGet('/nomenclaturas/sugestoes?tipo=cortes&busca='+encodeURIComponent(termo));if(seq!==sugestao)return;el('nomesProdutosManual').replaceChildren(...d.nomes.map(n=>{const o=document.createElement('option');o.value=n.nome;return o}))}catch{}},250)
})
el('formManual').addEventListener('submit',async e=>{
  e.preventDefault();if(enviando)return
  let dadosPecas,dadosResultado;try{dadosPecas=pecas.dados();dadosResultado=resultado.dados()}catch(e){erro(e.message);return}
  const d={chave_envio:chave,versao:editando?.versao,pecas:dadosPecas,...dadosResultado}
  for(const c of ['produto','variacao'])d[c]=el(c+'Manual').value.trim()
  enviando=true;el('camposManual').disabled=true;el('salvarManual').disabled=true;el('salvarManual').textContent='Salvando…';erro('')
  try{const r=editando?await apiPut('/manuais-corte/'+editando.id,d):await apiPost('/manuais-corte',d);sujo=false;el('editorManual').hidden=true;await listar();await abrir(r.manual.id)}catch(e){erro(e.message)}
  finally{enviando=false;el('camposManual').disabled=false;el('salvarManual').disabled=false;el('salvarManual').textContent='Salvar manual'}
})
el('fecharVisualizarManual').addEventListener('click',()=>dialog.close())
dialog.addEventListener('close',()=>{leitura++})
el('editarManual').addEventListener('click',()=>atual&&editar(atual))
el('imprimirManual').addEventListener('click',()=>{if(atual&&!imprimirFichaManual(atual))el('estadoVisualizarManual').textContent='Permita abrir a nova janela para imprimir a ficha.'})
async function arquivar(m){
  if(!m||enviando||copiando)return
  const aberto=dialog.open;if(aberto)dialog.close()
  if(!await confirmarAcao(`Arquivar ${m.produto} — ${m.variacao||'Padrão'}? Esta ficha deixará de aparecer nos cortes e na lista.`,{titulo:'Arquivar manual',confirmar:'Arquivar',perigosa:true})){if(aberto)dialog.showModal();return}
  if(aberto)dialog.showModal()
  el('arquivarManual').disabled=true
  try{await apiDelete('/manuais-corte/'+m.id,{versao:m.versao});if(aberto)dialog.close();await listar()}
  catch(e){if(aberto)el('estadoVisualizarManual').textContent=e.message;else aviso(e.message)}finally{el('arquivarManual').disabled=false}
}
el('arquivarManual').addEventListener('click',()=>arquivar(atual))
async function acaoCartao(id,executar){
  if(enviando||copiando)return
  const seq=++acaoLista;aviso('Carregando manual…')
  try{const d=await apiGet('/manuais-corte/'+id);if(seq!==acaoLista)return;aviso('Manual carregado.');await executar(d.manual)}catch(e){if(seq===acaoLista)aviso(e.message)}
}
async function iniciarDuplicacao(m){
  if(enviando||copiando||!await descartar())return
  sujo=false;el('editorManual').hidden=true;duplicando=m;chaveCopia=crypto.randomUUID()
  el('produtoDuplicarManual').value=m.produto;el('versaoDuplicarManual').value=(m.variacao?m.variacao.slice(0,90)+' — ':'')+'CÓPIA'
  el('erroDuplicarManual').hidden=true;el('dialogDuplicarManual').showModal();el('versaoDuplicarManual').focus()
}
el('formDuplicarManual').addEventListener('input',()=>{chaveCopia=crypto.randomUUID()})
el('formDuplicarManual').addEventListener('submit',async e=>{
  e.preventDefault();if(copiando||!duplicando)return
  copiando=true;el('camposDuplicarManual').disabled=true;el('cancelarDuplicarManual').disabled=true;el('confirmarDuplicarManual').disabled=true;el('confirmarDuplicarManual').textContent='Criando…';el('erroDuplicarManual').hidden=true
  try{
    const r=await apiPost(`/manuais-corte/${duplicando.id}/duplicar`,{chave_envio:chaveCopia,versao:duplicando.versao,produto:el('produtoDuplicarManual').value.trim(),variacao:el('versaoDuplicarManual').value.trim()})
    el('dialogDuplicarManual').close();await listar();await editar(r.manual)
  }catch(e){el('erroDuplicarManual').textContent=e.message;el('erroDuplicarManual').hidden=false}
  finally{copiando=false;el('camposDuplicarManual').disabled=false;el('cancelarDuplicarManual').disabled=false;el('confirmarDuplicarManual').disabled=false;el('confirmarDuplicarManual').textContent='Criar cópia'}
})
el('cancelarDuplicarManual').addEventListener('click',()=>{if(!copiando)el('dialogDuplicarManual').close()})
el('dialogDuplicarManual').addEventListener('cancel',e=>{if(copiando)e.preventDefault()})
document.addEventListener('click',e=>{for(const menu of document.querySelectorAll('.manual-card-menu[open]'))if(!menu.contains(e.target))menu.open=false})
window.addEventListener('beforeunload',e=>{if(sujo||enviando||copiando){e.preventDefault();e.returnValue=''}})
el('buscaManual').value=new URLSearchParams(location.search).get('produto')||''
listar()
