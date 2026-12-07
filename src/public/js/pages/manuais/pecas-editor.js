import {urlFotoManual} from './ficha.js'
import {confirmarAcao} from '../../core/confirmacao.js'
import {criarEditorFotos} from './foto-editor.js'

export function criarEditorPecas(raiz,{alterar,erro}){
  let pecas=[],contador=0
  const criar=(tag,pai,texto,classe)=>{const e=document.createElement(tag);if(texto)e.textContent=texto;if(classe)e.className=classe;pai.append(e);return e}
  function atualizar(){
    for(const [i,p] of pecas.entries()){
      p.titulo.textContent=`Peça ${i+1}`;p.remover.hidden=pecas.length===1
      p.nome.required=pecas.length>1;p.rotuloNome.textContent=pecas.length>1?'Nome da peça':'Nome da peça (opcional)'
    }
    document.getElementById('adicionarPecaManual').disabled=pecas.length>=6
  }
  function adicionar(d={},manual=null){
    if(pecas.length>=6)return
    const p={id:d.id??null},uid=`manual-peca-${++contador}`
    p.raiz=criar('section',raiz,'','manual-peca-editor')
    const topo=criar('div',p.raiz,'','manuais-topo');p.titulo=criar('h3',topo)
    p.remover=criar('button',topo,'Remover peça','inicio-link inicio-link-perigo');p.remover.type='button'
    function campo(tag,label,valor='',opcoes={}){
      const grupo=criar('div',p.raiz,'','form-group'),rotulo=criar('label',grupo,label),input=criar(tag,grupo)
      input.id=uid+'-'+Object.keys(p).length;rotulo.htmlFor=input.id
      Object.assign(input,opcoes);input.value=valor
      return {input,rotulo}
    }
    const n=campo('input','',d.nome||'',{maxLength:100,placeholder:'Ex.: BLAZER ou VESTIDO'})
    p.nome=n.input;p.rotuloNome=n.rotulo
    p.medidas=campo('textarea','Medidas e margens',d.medidas||'',{required:true,maxLength:6000,rows:4,placeholder:'Largura: ___ cm; comprimento: ___ cm\nMargem de corte: ___ cm'}).input
    p.orientacoes=campo('textarea','Orientações e cuidados (opcional)',d.orientacoes||'',{maxLength:6000,rows:2,placeholder:'Sentido do tecido, montagem e outros cuidados.'}).input
    const grupoFoto=criar('div',p.raiz,'','form-group')
    criar('span',grupoFoto,'Fotos do risco (opcional)','manual-foto-rotulo')
    p.fotoEditor=criarEditorFotos(grupoFoto,{legendasIniciais:d.foto_legendas,urlsIniciais:[1,2,3].map(n=>(d.fotos_posicoes??(d.tem_foto?[1]:[])).includes(n)?urlFotoManual(manual,d,n):''),alterar,erro})
    p.remover.addEventListener('click',async()=>{
      if(pecas.length===1)return
      if(!await confirmarAcao(`Remover ${p.nome.value.trim()||'esta peça'} desta ficha? A remoção será aplicada ao salvar.`,{titulo:'Remover peça',confirmar:'Remover',perigosa:true}))return
      if(document.getElementById('camposManual').disabled||!pecas.includes(p))return
      p.fotoEditor.destruir();pecas=pecas.filter(x=>x!==p);p.raiz.remove();atualizar();alterar()
    })
    pecas.push(p);atualizar();return p
  }
  return {
    carregar(manual){pecas.forEach(p=>p.fotoEditor.destruir());pecas=[];raiz.replaceChildren();for(const d of manual?.pecas?.length?manual.pecas:[manual||{}])adicionar(d,manual)},
    adicionar(){const p=adicionar();if(p){alterar();p.nome.focus()}},
    dados(){
      return pecas.map(p=>({id:p.id,nome:p.nome.value.trim(),medidas:p.medidas.value.trim(),orientacoes:p.orientacoes.value.trim(),...p.fotoEditor.dados()}))
    }
  }
}
