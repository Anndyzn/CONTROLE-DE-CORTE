export const urlFotoManual = (m,p=null) => `/manuais-corte/${encodeURIComponent(m.id)}${p?.id?'/pecas/'+encodeURIComponent(p.id):''}/foto?v=${encodeURIComponent(m.versao)}`
export const urlFotoResultadoManual = m => `/manuais-corte/${encodeURIComponent(m.id)}/resultado/foto?v=${encodeURIComponent(m.versao)}`
export const pecasDoManual = m => m.pecas?.length?m.pecas:[m]
export function renderizarFichaManual(raiz, m) {
  raiz.replaceChildren()
  const criar = (tag, texto, pai, classe) => { const e=document.createElement(tag);if(texto)e.textContent=texto;if(classe)e.className=classe;pai.append(e);return e }
  criar('p', `${m.variacao || 'Padrão'} · Atualizado em ${new Date(m.atualizado_em).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}`,raiz,'small-help')
  const foto=(bloco,url,alt)=>{
    const s=criar('section','',bloco,'manual-secao')
    const img=criar('img','',s,'manual-foto');img.alt=alt;img.src=url
    const ampliar=criar('button','Ampliar foto',s,'btn-secondary');ampliar.type='button';ampliar.setAttribute('aria-expanded','false')
    ampliar.addEventListener('click',()=>{const grande=img.classList.toggle('ampliada');ampliar.textContent=grande?'Reduzir foto':'Ampliar foto';ampliar.setAttribute('aria-expanded',String(grande))})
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
      foto(bloco,urlFotoManual(m,m.pecas?.[i]),`Risco de ${p.nome||m.produto} — ${m.variacao||'padrão'}`)
    }
  }
  if(m.resultado||m.tem_foto_resultado){
    const bloco=criar('section','',raiz,'manual-peca-ficha manual-resultado-ficha');criar('h3','Resultado do corte',bloco)
    if(m.resultado)criar('div',m.resultado,bloco,'manual-orientacoes')
    if(m.tem_foto_resultado)foto(bloco,urlFotoResultadoManual(m),`Resultado do corte completo — ${m.produto}`)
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
  const pecas=pecasDoManual(m);let pendentes=pecas.filter(p=>p.tem_foto).length+(m.tem_foto_resultado?1:0),falhas=0
  const botao=add('button',pendentes?'Carregando fotos…':'Imprimir ficha');botao.type='button';botao.disabled=pendentes>0;botao.addEventListener('click',()=>janela.print())
  const terminar=()=>{if(--pendentes===0){botao.disabled=false;botao.textContent=falhas?'Imprimir com fotos disponíveis':'Imprimir ficha'}}
  const incluirFoto=(url,alt)=>{
    const img=doc.createElement('img');img.alt=alt;img.onload=terminar
    img.onerror=()=>{falhas++;const aviso=doc.createElement('p');aviso.textContent='Foto indisponível nesta impressão. Feche e tente novamente se precisar do risco.';img.after(aviso);terminar()}
    img.src=url;doc.body.append(img)
  }
  for(const [i,p] of pecas.entries()){
    add('h2',p.nome||'Medidas do produto');add('h3','Medidas e margens');add('div',p.medidas).className='texto'
    if(p.orientacoes){add('h3','Orientações e cuidados');add('div',p.orientacoes).className='texto'}
    if(!p.tem_foto)continue
    add('h3','Foto do risco');incluirFoto(urlFotoManual(m,m.pecas?.[i]),`Risco de ${p.nome||m.produto}`)
  }
  if(m.resultado||m.tem_foto_resultado){
    add('h2','Resultado do corte')
    if(m.resultado)add('div',m.resultado).className='texto'
    if(m.tem_foto_resultado)incluirFoto(urlFotoResultadoManual(m),`Resultado do corte completo — ${m.produto}`)
  }
  return true
}
