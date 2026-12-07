import {prepararFotoManual} from './preparar-foto.js'
import {visualizarFotoManual} from './ficha.js'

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
    estado.setAttribute('data-alterada',String(!!foto||remover))
    if(foto||remover)estado.textContent='Alteração não salva · '+estado.textContent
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
  ver.addEventListener('click',()=>{if(url)visualizarFotoManual(url)})
  excluir.addEventListener('click',()=>{++token;pendente=false;foto=null;url='';falha='';remover=!!urlInicial;arquivo.value='';camera.value='';erro('');alterar();atualizar()})
  desfazer.addEventListener('click',()=>{++token;pendente=false;foto=null;url=urlInicial;falha='';remover=false;arquivo.value='';camera.value='';erro('');alterar();atualizar()})
  previa.addEventListener('error',()=>{if(url&&!pendente)estado.textContent='Não foi possível carregar a prévia. Use Ver foto para tentar abrir a imagem.'})
  atualizar()
  return {
    dados(){if(pendente)throw new Error('Aguarde o preparo da última foto antes de salvar.');return {foto,remover_foto:remover}},
    destruir(){descartado=true;++token}
  }
}

// Cada posicao e independente: remover uma foto nao desloca as demais.
export function criarEditorFotos(raiz,{urlsIniciais=[],legendasIniciais=[],alterar=()=>{},erro,preparar}){
  const grade=document.createElement('div');grade.className='manual-fotos-editor';raiz.append(grade)
  const adicionar=document.createElement('button');adicionar.type='button';adicionar.className='btn-secondary';adicionar.textContent='+ Adicionar foto';raiz.append(adicionar)
  const ajuda=document.createElement('p');ajuda.className='small-help';ajuda.textContent='Até 3 fotos neste bloco. Cada foto pode ser visualizada, substituída ou excluída.';raiz.append(ajuda)
  const editores=new Map(),legendas=new Map()
  function incluir(posicao){
    const bloco=document.createElement('section');bloco.className='manual-foto-slot';grade.append(bloco)
    const titulo=document.createElement('h4');titulo.textContent=`Foto ${posicao}`;bloco.append(titulo)
    editores.set(posicao,criarEditorFoto(bloco,{urlInicial:urlsIniciais[posicao-1]||'',alterar,erro,preparar}))
    const rotulo=document.createElement('label');rotulo.className='manual-legenda-campo';rotulo.textContent='Legenda (opcional)'
    const legenda=document.createElement('input');legenda.type='text';legenda.maxLength=200;legenda.value=legendasIniciais[posicao-1]||'';legenda.placeholder='Ex.: Frente do blazer';legenda.addEventListener('input',alterar);rotulo.append(legenda);bloco.append(rotulo);legendas.set(posicao,legenda)
    adicionar.hidden=editores.size===3
  }
  incluir(1)
  for(const n of [2,3])if(urlsIniciais[n-1])incluir(n)
  adicionar.addEventListener('click',()=>{const n=[1,2,3].find(n=>!editores.has(n));if(n)incluir(n)})
  return {
    dados(){const dados={foto_legendas:[1,2,3].map(n=>legendas.get(n)?.value.trim()||'')};for(const n of [1,2,3]){const d=editores.get(n)?.dados()||{foto:null,remover_foto:false},s=n===1?'':'_'+n;dados['foto'+s]=d.foto;dados['remover_foto'+s]=d.remover_foto}return dados},
    destruir(){for(const e of editores.values())e.destruir()}
  }
}
