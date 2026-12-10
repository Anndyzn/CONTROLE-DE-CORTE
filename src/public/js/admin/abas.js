export function inicializarAbasAdmin(){
 const abas=[['abaCorrecoesAdmin','painelCorrecoesAdmin'],['abaNomesAdmin','painelNomesAdmin'],['abaHistoricoAdmin','painelHistoricoAdmin'],['abaPedidosAdmin','painelPedidosAdmin'],['abaAvisosAdmin','painelAvisosAdmin']].filter(([id])=>document.getElementById(id))
 function selecionar(indice,focar=false){
  abas.forEach(([id,painel],i)=>{const botao=document.getElementById(id);botao.setAttribute('aria-selected',String(i===indice));botao.tabIndex=i===indice?0:-1;document.getElementById(painel).hidden=i!==indice;if(i===indice&&focar)botao.focus()})
  const ajuda=document.getElementById('ajudaAbaAdmin')
  if(ajuda)ajuda.textContent=[
   'Busque um corte para corrigir produto, produção ou PIs.',
   'Organize os nomes usados no controle e confira os vínculos que faltam para o Sankhya.',
   'Confira o que mudou, o motivo e o responsável. Alterações feitas juntas aparecem agrupadas.',
   'Confira os pedidos da equipe, abra o corte para corrigir e registre a resposta ao concluir.',
   'Edite os lembretes de turno, envie avisos na hora ou agende uma mensagem. Horários de Brasília.'
  ][indice]
 }
 abas.forEach(([id],i)=>{
  const b=document.getElementById(id)
  b.addEventListener('click',()=>selecionar(i))
  b.addEventListener('keydown',e=>{let proxima;if(e.key==='ArrowRight')proxima=(i+1)%abas.length;if(e.key==='ArrowLeft')proxima=(i+abas.length-1)%abas.length;if(e.key==='Home')proxima=0;if(e.key==='End')proxima=abas.length-1;if(proxima!==undefined){e.preventDefault();selecionar(proxima,true)}})
 })
 selecionar(globalThis.location?.hash==='#pedidos'?abas.findIndex(([id])=>id==='abaPedidosAdmin'):0)
}
