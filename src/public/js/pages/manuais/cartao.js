import {urlFotoManual,urlFotoResultadoManual} from './ficha.js'

export function criarCartaoManual(m,abrir,acoes={}){
  const criar=(tag,texto,classe)=>{const e=document.createElement(tag);if(texto)e.textContent=texto;if(classe)e.className=classe;return e}
  const card=criar('button','','manual-card btn-secondary');card.type='button'
  card.setAttribute('aria-label',`${m.produto} — ${m.variacao||'Padrão'}. Abrir manual`)
  const miniatura=criar('span','','manual-card-imagem'),reserva=criar('span','Sem foto','manual-card-sem-foto');miniatura.append(reserva)
  const url=m.tem_foto_resultado?urlFotoResultadoManual(m,m.fotos_resultado_posicoes?.[0]??null):m.foto_peca_id?urlFotoManual(m,{id:m.foto_peca_id},m.foto_peca_posicao??null):null
  if(url){
    const img=criar('img');img.alt='';img.loading='lazy';img.decoding='async';img.width=84;img.height=84
    img.addEventListener('load',()=>{miniatura.classList.add('com-foto');reserva.hidden=true})
    img.addEventListener('error',()=>{img.hidden=true;reserva.hidden=false;reserva.textContent='Foto indisponível'})
    img.src=url;miniatura.append(img)
  }
  const conteudo=criar('span','','manual-card-conteudo')
  conteudo.append(criar('strong',m.produto),criar('span',`Versão: ${m.variacao||'Padrão'}`,'manual-card-versao'))
  const pecas=m.nomes_pecas?.filter(Boolean).join(' + ')
  if(pecas)conteudo.append(criar('span',pecas,'small-help'))
  conteudo.append(criar('span','Abrir manual →','manual-card-abrir'))
  card.append(miniatura,conteudo);card.addEventListener('click',()=>abrir(m.id))
  const caixa=criar('article','','manual-cartao');caixa.append(card)
  const menu=criar('details','','manual-card-menu'),resumo=criar('summary','⋯')
  resumo.setAttribute('aria-label',`Ações de ${m.produto} — ${m.variacao||'Padrão'}`)
  const opcoes=criar('div','','manual-card-opcoes');menu.append(resumo,opcoes)
  for(const [acao,rotulo] of [['editar','Editar'],['duplicar','Duplicar'],['arquivar','Arquivar']]){
    if(!acoes[acao])continue
    const b=criar('button',rotulo,acao==='arquivar'?'manual-opcao-perigo':'');b.type='button'
    b.addEventListener('click',()=>{menu.open=false;acoes[acao](m.id)});opcoes.append(b)
  }
  menu.addEventListener('keydown',e=>{if(e.key==='Escape'){menu.open=false;resumo.focus()}})
  if(opcoes.children.length)caixa.append(menu)
  return caixa
}
