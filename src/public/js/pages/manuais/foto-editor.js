import {prepararFotoManual} from './preparar-foto.js'

function visualizarFoto(url){
  let dialog=document.getElementById('fotoManualAmpliada')
  if(!dialog){
    dialog=document.createElement('dialog');dialog.id='fotoManualAmpliada';dialog.className='manual-dialog manual-foto-dialog';dialog.setAttribute('aria-label','Visualizar foto do manual')
    const fechar=document.createElement('button');fechar.type='button';fechar.textContent='Fechar';fechar.className='btn-secondary';fechar.addEventListener('click',()=>dialog.close())
    const img=document.createElement('img');img.alt='Foto do manual ampliada';dialog.append(fechar,img);document.body.append(dialog)
  }
  dialog.querySelector('img').src=url;dialog.showModal()
}

export function criarEditorFoto(raiz,{urlInicial='',alterar=()=>{},erro,preparar=prepararFotoManual}){
  const criar=(tag,texto,classe)=>{const e=document.createElement(tag);if(texto)e.textContent=texto;if(classe)e.className=classe;return e}
  raiz.classList.add('manual-editor-foto')
  const previa=criar('img','','manual-previa');previa.alt='Foto do risco cadastrada ou selecionada'
  const estado=criar('p','','small-help');estado.setAttribute('role','status')
  const acoes=criar('div','','manual-foto-acoes')
  const arquivo=criar('input'),camera=criar('input')
  for(const input of [arquivo,camera]){input.type='file';input.accept='image/jpeg,image/png,image/webp';input.hidden=true}
  camera.accept='image/*';camera.setAttribute('capture','environment')
  const ver=criar('button','Ver foto','btn-secondary'),tirar=criar('button','Tirar foto','btn-secondary'),escolher=criar('button','Escolher foto','btn-secondary'),excluir=criar('button','Excluir foto','inicio-link inicio-link-perigo'),desfazer=criar('button','Desfazer','inicio-link')
  for(const b of [ver,tirar,escolher,excluir,desfazer])b.type='button'
  acoes.append(ver,tirar,escolher,excluir,desfazer);raiz.append(previa,estado,acoes,arquivo,camera)
  let foto=null,remover=false,pendente=false,token=0,descartado=false,url=urlInicial,ajustada=false,falha=''
  function atualizar(){
    previa.hidden=!url;if(url&&previa.getAttribute('src')!==url)previa.src=url;if(!url)previa.removeAttribute('src')
    ver.hidden=!url;excluir.hidden=!url&&!pendente;desfazer.hidden=!foto&&!remover
    escolher.textContent=url?'Substituir foto':'Escolher foto'
    estado.textContent=pendente?'Preparando a última foto selecionada…':falha|| (remover?'A foto será excluída ao salvar o manual.':foto?(ajustada?'Nova foto pronta. Tamanho ajustado automaticamente. Salve o manual.':'Nova foto selecionada. Salve o manual para substituir.'):url?'Foto já cadastrada. Você pode visualizar, substituir ou excluir.':'Sem foto. Tire uma foto ou escolha um arquivo; fotos maiores serão ajustadas automaticamente.')
  }
  async function selecionar(input){
    const file=input.files[0];if(!file)return
    const seq=++token;pendente=true;falha='';erro('');alterar();atualizar()
    try{
      const nova=await preparar(file);if(descartado||seq!==token)return
      foto=nova.foto;url=nova.url;ajustada=nova.ajustada;remover=false;alterar()
    }catch(e){if(!descartado&&seq===token){erro(e.message);falha='Não foi possível usar a nova foto. A seleção anterior foi mantida.'}}
    finally{if(!descartado&&seq===token){pendente=false;input.value='';atualizar()}}
  }
  arquivo.addEventListener('change',()=>selecionar(arquivo));camera.addEventListener('change',()=>selecionar(camera))
  escolher.addEventListener('click',()=>{arquivo.value='';arquivo.click()});tirar.addEventListener('click',()=>{camera.value='';camera.click()})
  ver.addEventListener('click',()=>{if(url)visualizarFoto(url)})
  excluir.addEventListener('click',()=>{++token;pendente=false;foto=null;url='';falha='';remover=!!urlInicial;arquivo.value='';camera.value='';erro('');alterar();atualizar()})
  desfazer.addEventListener('click',()=>{++token;pendente=false;foto=null;url=urlInicial;falha='';remover=false;arquivo.value='';camera.value='';erro('');alterar();atualizar()})
  previa.addEventListener('error',()=>{if(url&&!pendente)estado.textContent='Não foi possível carregar a prévia. Use Ver foto para tentar abrir a imagem.'})
  atualizar()
  return {
    dados(){if(pendente)throw new Error('Aguarde o preparo da última foto antes de salvar.');return {foto,remover_foto:remover}},
    destruir(){descartado=true;++token}
  }
}
