export const urlFotoManual = (m,p=null,posicao=null) => `/manuais-corte/${encodeURIComponent(m.id)}${p?.id?'/pecas/'+encodeURIComponent(p.id):''}/foto?v=${encodeURIComponent(m.versao)}${posicao===null?'':'&posicao='+posicao}`
export const urlFotoResultadoManual = (m,posicao=null) => `/manuais-corte/${encodeURIComponent(m.id)}/resultado/foto?v=${encodeURIComponent(m.versao)}${posicao===null?'':'&posicao='+posicao}`
export const posicoesFotosManual = p => p.fotos_posicoes??(p.tem_foto?[1]:[])
export const posicoesResultadoManual = m => m.fotos_resultado_posicoes??(m.tem_foto_resultado?[1]:[])
export const pecasDoManual = m => m.pecas?.length?m.pecas:[m]
export function visualizarFotoManual(url,descricao='Foto do manual'){
  let dialog=document.getElementById('fotoManualAmpliada')
  if(!dialog){
    const criar=(tag,texto,classe)=>{const e=document.createElement(tag);if(texto)e.textContent=texto;if(classe)e.className=classe;return e}
    dialog=criar('dialog','','manual-dialog manual-foto-dialog');dialog.id='fotoManualAmpliada';dialog.setAttribute('aria-label','Visualizar foto do manual')
    const barra=criar('div','','visualizador-barra'),titulo=criar('strong','Foto do manual'),fechar=criar('button','Fechar','btn-secondary');fechar.type='button';barra.append(titulo,fechar)
    const controles=criar('div','','visualizador-controles'),menos=criar('button','−','btn-secondary'),mais=criar('button','+','btn-secondary'),girar=criar('button','Girar 90°','btn-secondary'),ajustar=criar('button','Ajustar à tela','btn-secondary'),escala=criar('span','100%')
    menos.setAttribute('aria-label','Diminuir zoom');mais.setAttribute('aria-label','Aumentar zoom');escala.setAttribute('role','status')
    for(const b of [menos,mais,girar,ajustar])b.type='button'
    controles.append(menos,escala,mais,girar,ajustar)
    const aviso=criar('p','Carregando foto…','small-help'),palco=criar('div','','visualizador-palco'),moldura=criar('div','','visualizador-moldura'),img=criar('img','','visualizador-imagem')
    palco.tabIndex=0;palco.setAttribute('aria-label','Foto ampliada. Use as barras de rolagem para navegar.');moldura.append(img);palco.append(moldura)
    dialog.append(barra,controles,aviso,palco);document.body.append(dialog)
    let zoom=1,angulo=0,pronta=false
    function atualizar(){
      for(const b of [menos,mais,girar,ajustar])b.disabled=!pronta
      if(!pronta)return
      menos.disabled=zoom<=0.5;mais.disabled=zoom>=4;escala.textContent=`${Math.round(zoom*100)}% · ${angulo}°`
      const girada=angulo%180!==0,w=img.naturalWidth,h=img.naturalHeight
      const base=Math.min(1,Math.max(1,(palco.clientWidth||900)-28)/(girada?h:w),Math.max(1,(palco.clientHeight||600)-28)/(girada?w:h))
      const largura=w*base*zoom,altura=h*base*zoom
      moldura.style.width=`${girada?altura:largura}px`;moldura.style.height=`${girada?largura:altura}px`
      img.style.width=`${largura}px`;img.style.height=`${altura}px`;img.style.transform=`translate(-50%,-50%) rotate(${angulo}deg)`
    }
    function ampliar(delta){zoom=Math.max(.5,Math.min(4,zoom+delta));atualizar()}
    menos.addEventListener('click',()=>ampliar(-.25));mais.addEventListener('click',()=>ampliar(.25))
    girar.addEventListener('click',()=>{angulo=(angulo+90)%360;atualizar()});ajustar.addEventListener('click',()=>{zoom=1;angulo=0;atualizar();palco.scrollTop=0;palco.scrollLeft=0})
    palco.addEventListener('wheel',e=>{if(e.ctrlKey&&pronta){e.preventDefault();ampliar(e.deltaY<0?.25:-.25)}},{passive:false})
    fechar.addEventListener('click',()=>dialog.close())
    img.addEventListener('load',()=>{pronta=true;img.hidden=false;aviso.textContent='Zoom e rotação são apenas para visualizar; a foto cadastrada permanece igual.';atualizar()})
    img.addEventListener('error',()=>{pronta=false;img.hidden=true;aviso.textContent='Não foi possível carregar a foto. Feche e tente abrir novamente.';atualizar()})
    window.addEventListener?.('resize',()=>{if(dialog.open)atualizar()})
    dialog._abrirFoto=(src,alt)=>{
      zoom=1;angulo=0;pronta=false;img.hidden=true;titulo.textContent=alt;img.alt=alt;aviso.textContent='Carregando foto…';escala.textContent='100%'
      atualizar();if(!dialog.open)dialog.showModal();palco.scrollTop=0;palco.scrollLeft=0;img.src=src
    }
  }
  dialog._abrirFoto(url,descricao)
}
export function renderizarFichaManual(raiz, m) {
  raiz.replaceChildren()
  const criar = (tag, texto, pai, classe) => { const e=document.createElement(tag);if(texto)e.textContent=texto;if(classe)e.className=classe;pai.append(e);return e }
  criar('p', `${m.variacao || 'Padrão'} · Atualizado em ${new Date(m.atualizado_em).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}`,raiz,'small-help')
  const foto=(bloco,url,alt,legenda)=>{
    const s=criar('section','',bloco,'manual-secao')
    const img=criar('img','',s,'manual-foto');img.alt=legenda||alt;img.src=url
    if(legenda)criar('p',legenda,s,'manual-foto-legenda')
    const ampliar=criar('button','Ampliar foto',s,'btn-secondary');ampliar.type='button';ampliar.setAttribute('aria-expanded','false')
    ampliar.addEventListener('click',()=>visualizarFotoManual(url,legenda||alt))
    img.addEventListener('error',()=>{img.hidden=true;ampliar.hidden=true;criar('p','Não foi possível carregar a foto. Reabra a ficha para tentar novamente.',s,'manual-erro')},{once:true})
  }
  for(const [i,p] of pecasDoManual(m).entries()){
    const bloco=criar('section','',raiz,'manual-peca-ficha')
    criar('h3',p.nome||'Medidas do produto',bloco)
    const secao = (titulo, texto, classe) => {const s=criar('section','',bloco,'manual-secao');criar('h4',titulo,s);criar('div',texto,s,classe)}
    secao('Medidas e margens',p.medidas,'manual-medidas')
    if(p.orientacoes)secao('Orientações e cuidados',p.orientacoes,'manual-orientacoes')
    if(p.tem_foto){
      criar('h4','Foto do risco',bloco)
      const galeria=criar('div','',bloco,'manual-fotos-ficha')
      for(const n of posicoesFotosManual(p))foto(galeria,urlFotoManual(m,m.pecas?.[i],p.fotos_posicoes?n:null),`Risco de ${p.nome||m.produto} — ${m.variacao||'padrão'}`,p.foto_legendas?.[n-1])
    }
  }
  if(m.resultado||m.tem_foto_resultado){
    const bloco=criar('section','',raiz,'manual-peca-ficha manual-resultado-ficha');criar('h3','Resultado do corte',bloco)
    if(m.resultado)criar('div',m.resultado,bloco,'manual-orientacoes')
    const galeria=criar('div','',bloco,'manual-fotos-ficha')
    for(const n of posicoesResultadoManual(m))foto(galeria,urlFotoResultadoManual(m,m.fotos_resultado_posicoes?n:null),`Resultado do corte completo — ${m.produto}`,m.foto_resultado_legendas?.[n-1])
  }
}
export function imprimirFichaManual(m) {
  const janela=window.open('','_blank')
  if(!janela)return false
  janela.opener=null
  const doc=janela.document;doc.title=`Manual — ${m.produto}${m.variacao?' — '+m.variacao:''}`
  doc.documentElement.lang='pt-BR'
  const estilo=doc.createElement('style');estilo.textContent='body{font:14px Arial;color:#162d46;margin:28px}h1{font-size:22px}h2{font-size:18px;margin-top:24px;border-top:1px solid #ccd6e0;padding-top:16px}h3{font-size:13px}.texto{white-space:pre-wrap;line-height:1.7;overflow-wrap:anywhere}img{display:block;max-width:100%;max-height:650px;object-fit:contain}button{padding:10px 18px;margin:10px 0}@media print{button{display:none}body{margin:0}img{max-height:20cm;break-inside:avoid}h2,h3{break-after:avoid}}';doc.head.append(estilo)
  const add=(tag,texto)=>{const e=doc.createElement(tag);e.textContent=texto;doc.body.append(e);return e}
  add('h1',m.produto);add('p',`${m.variacao||'Padrão'} · Atualizado em ${new Date(m.atualizado_em).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}`)
  const pecas=pecasDoManual(m);let pendentes=pecas.reduce((s,p)=>s+posicoesFotosManual(p).length,0)+posicoesResultadoManual(m).length,falhas=0
  const botao=add('button',pendentes?'Carregando fotos…':'Imprimir ficha');botao.type='button';botao.disabled=pendentes>0;botao.addEventListener('click',()=>janela.print())
  const terminar=()=>{if(--pendentes===0){botao.disabled=false;botao.textContent=falhas?'Imprimir com fotos disponíveis':'Imprimir ficha'}}
  const incluirFoto=(url,alt,legenda)=>{
    const img=doc.createElement('img');img.alt=legenda||alt;img.onload=terminar
    img.onerror=()=>{falhas++;const aviso=doc.createElement('p');aviso.textContent='Foto indisponível nesta impressão. Feche e tente novamente se precisar do risco.';img.after(aviso);terminar()}
    img.src=url;doc.body.append(img)
    if(legenda)add('p',legenda).className='texto'
  }
  for(const [i,p] of pecas.entries()){
    add('h2',p.nome||'Medidas do produto');add('h3','Medidas e margens');add('div',p.medidas).className='texto'
    if(p.orientacoes){add('h3','Orientações e cuidados');add('div',p.orientacoes).className='texto'}
    if(!p.tem_foto)continue
    add('h3','Foto do risco');for(const n of posicoesFotosManual(p))incluirFoto(urlFotoManual(m,m.pecas?.[i],p.fotos_posicoes?n:null),`Risco de ${p.nome||m.produto}`,p.foto_legendas?.[n-1])
  }
  if(m.resultado||m.tem_foto_resultado){
    add('h2','Resultado do corte')
    if(m.resultado)add('div',m.resultado).className='texto'
    for(const n of posicoesResultadoManual(m))incluirFoto(urlFotoResultadoManual(m,m.fotos_resultado_posicoes?n:null),`Resultado do corte completo — ${m.produto}`,m.foto_resultado_legendas?.[n-1])
  }
  return true
}
