import {urlFotoResultadoManual} from './ficha.js'

export function criarEditorResultado({erro}){
  const el=id=>document.getElementById(id),arquivo=el('fotoResultadoManual'),previa=el('previaResultadoManual'),remover=el('removerResultadoManual')
  let foto=null,pendente=false,token=0,manual=null
  arquivo.addEventListener('change',async()=>{
    const seq=++token,file=arquivo.files[0];foto=null;pendente=false;previa.hidden=true;erro('')
    if(!file)return
    if(file.size>2097152||!['image/jpeg','image/png','image/webp'].includes(file.type)){erro('Selecione uma foto do resultado em JPG, PNG ou WebP de até 2 MB.');arquivo.value='';return}
    pendente=true
    try{
      const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('Falha na leitura'));r.readAsDataURL(file)})
      const img=new Image();img.src=data;await img.decode()
      if(seq!==token)return
      foto={tipo:file.type,base64:data.split(',')[1]};previa.src=data;previa.hidden=false;remover.checked=false
    }catch{if(seq===token){erro('Não foi possível abrir a foto do resultado. Selecione outra imagem.');arquivo.value=''}}
    finally{if(seq===token)pendente=false}
  })
  remover.addEventListener('change',()=>{
    ++token;pendente=false;foto=null;arquivo.value='';previa.hidden=remover.checked||!manual?.tem_foto_resultado
    if(!previa.hidden)previa.src=urlFotoResultadoManual(manual)
  })
  return {
    carregar(m){
      ++token;foto=null;pendente=false;manual=m;arquivo.value='';remover.checked=false
      el('resultadoManual').value=m?.resultado||'';el('removerResultadoManualLinha').hidden=!m?.tem_foto_resultado
      previa.hidden=!m?.tem_foto_resultado;if(m?.tem_foto_resultado)previa.src=urlFotoResultadoManual(m);else previa.removeAttribute('src')
    },
    dados(){
      if(pendente||arquivo.files.length&&!foto)throw new Error('Aguarde a leitura da foto do resultado ou selecione a imagem novamente.')
      return {resultado:el('resultadoManual').value.trim(),foto_resultado:foto,remover_foto_resultado:remover.checked}
    }
  }
}
