import {urlFotoManual} from './ficha.js'
import {confirmarAcao} from '../../core/confirmacao.js'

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
    const p={id:d.id??null,foto:null,pendente:false,token:0},uid=`manual-peca-${++contador}`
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
    p.arquivo=campo('input','Foto do risco (opcional)','',{type:'file',accept:'image/jpeg,image/png,image/webp'}).input
    criar('span',p.raiz,'JPG, PNG ou WebP, até 2 MB.','small-help')
    p.previa=criar('img',p.raiz,'','manual-previa');p.previa.alt='Prévia da foto desta peça';p.previa.hidden=!d.tem_foto
    if(d.tem_foto)p.previa.src=urlFotoManual(manual,d)
    const rem=criar('label',p.raiz,'','manual-remover');rem.hidden=!d.tem_foto
    p.removerFoto=criar('input',rem);p.removerFoto.type='checkbox';criar('span',rem,'Remover a foto existente')
    p.arquivo.addEventListener('change',async()=>{
      const token=++p.token,file=p.arquivo.files[0];p.foto=null;p.pendente=false;p.previa.hidden=true;erro('')
      if(!file)return
      if(file.size>2097152||!['image/jpeg','image/png','image/webp'].includes(file.type)){erro('Selecione JPG, PNG ou WebP de até 2 MB.');p.arquivo.value='';return}
      p.pendente=true
      try{
        const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('Falha ao ler foto'));r.readAsDataURL(file)})
        const img=new Image();img.src=data;await img.decode()
        if(token!==p.token||!pecas.includes(p))return
        p.foto={tipo:file.type,base64:data.split(',')[1]};p.previa.src=data;p.previa.hidden=false;p.removerFoto.checked=false
      }catch{if(token===p.token&&pecas.includes(p)){erro('Não foi possível abrir a imagem. Selecione outra foto.');p.arquivo.value=''}}
      finally{if(token===p.token)p.pendente=false}
    })
    p.removerFoto.addEventListener('change',()=>{
      ++p.token;p.pendente=false;p.foto=null;p.arquivo.value=''
      p.previa.hidden=p.removerFoto.checked||!d.tem_foto
      if(!p.previa.hidden)p.previa.src=urlFotoManual(manual,d)
    })
    p.remover.addEventListener('click',async()=>{
      if(pecas.length===1)return
      if(!await confirmarAcao(`Remover ${p.nome.value.trim()||'esta peça'} desta ficha? A remoção será aplicada ao salvar.`,{titulo:'Remover peça',confirmar:'Remover',perigosa:true}))return
      if(document.getElementById('camposManual').disabled||!pecas.includes(p))return
      ++p.token;pecas=pecas.filter(x=>x!==p);p.raiz.remove();atualizar();alterar()
    })
    pecas.push(p);atualizar();return p
  }
  return {
    carregar(manual){pecas.forEach(p=>++p.token);pecas=[];raiz.replaceChildren();for(const d of manual?.pecas?.length?manual.pecas:[manual||{}])adicionar(d,manual)},
    adicionar(){const p=adicionar();if(p){alterar();p.nome.focus()}},
    dados(){
      if(pecas.some(p=>p.pendente||p.arquivo.files.length&&!p.foto))throw new Error('Aguarde a leitura das fotos ou selecione a imagem novamente.')
      return pecas.map(p=>({id:p.id,nome:p.nome.value.trim(),medidas:p.medidas.value.trim(),orientacoes:p.orientacoes.value.trim(),foto:p.foto,remover_foto:p.removerFoto.checked}))
    }
  }
}
