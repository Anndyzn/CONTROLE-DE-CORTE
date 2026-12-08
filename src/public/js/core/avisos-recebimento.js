import {apiGet} from './api.js'
import {liberarSomAvisos,somAvisosLiberado,tocarSomAviso} from './avisos-som.js'
let iniciado=false,abrirCorteAviso=null,abrindoCorte=false
export function definirAberturaCorteAviso(abrir){abrirCorteAviso=abrir}

export function inicializarAvisosSistema(){
  if(iniciado)return
  iniciado=true
  const perfil=document.documentElement?.dataset||{}
  const chave=`controle-corte.avisos.v1:${perfil.ambiente||'producao'}:${perfil.login||'equipe'}`
  let memoria={fechados:{},tocados:{},som:true},dados=null,aviso=null,idExibido=null,conteudoExibido='',carregando=false,tocando=false,geracao=0,recebidoEm=0
  const parametros=new URLSearchParams(window.location?.search||'')
  const simulacao=parametros.get('simularLembrete')==='1'
  function preferencias(){
    if(!simulacao)try{const p=JSON.parse(localStorage.getItem(chave)||'null');const mapa=v=>v&&typeof v==='object'&&!Array.isArray(v);if(p&&mapa(p.fechados)&&mapa(p.tocados))memoria={...p,som:p.som!==false}}catch{}
    return memoria
  }
  function gravar(grupo,id,som){
    const p=preferencias()
    if(grupo)p[grupo][id]=Date.now()
    if(typeof som==='boolean')p.som=som
    for(const nome of ['fechados','tocados'])p[nome]=Object.fromEntries(Object.entries(p[nome]).sort((a,b)=>a[1]-b[1]).slice(-100))
    memoria=p
    if(!simulacao)try{localStorage.setItem(chave,JSON.stringify(p))}catch{}
  }
  function esconder(){aviso?.remove();aviso=null;idExibido=null;geracao++}
  const criar=(tag,texto)=>{const e=document.createElement(tag);if(texto)e.textContent=texto;return e}
  function ativos(){
    if(!dados)return []
    const agora=new Date(dados.agora).getTime()+Math.max(0,Date.now()-recebidoEm)
    return dados.ativos.filter(a=>simulacao||(new Date(a.inicio_em).getTime()<=agora&&new Date(a.fim_em).getTime()>agora))
  }
  async function tocar(a){
    if(tocando||!a.som||preferencias().som===false||preferencias().tocados[a.id]||document.visibilityState==='hidden')return
    tocando=true
    try{if(tocarSomAviso())gravar('tocados',a.id)}finally{tocando=false}
  }
  function renderizar(forcar=false){
    const p=preferencias(),fila=ativos().filter(a=>!p.fechados[a.id]),a=fila[0]
    if(!a){esconder();return}
    if(document.visibilityState==='hidden')return
    const conteudo=JSON.stringify([a.titulo,a.mensagem,a.som,a.horario,a.trabalhos,fila.length])
    if(aviso&&idExibido===a.id&&conteudoExibido===conteudo&&!forcar){tocar(a);return}
    esconder();idExibido=a.id;conteudoExibido=conteudo
    aviso=criar('aside');aviso.className='lembrete-turno';aviso.setAttribute('role','status');aviso.setAttribute('aria-live','polite')
    if(simulacao){const legenda=criar('small','SIMULAÇÃO · somente neste computador');legenda.className='lembrete-turno-simulacao';aviso.append(legenda)}
    if(fila.length>1)aviso.append(criar('small',`${fila.length} avisos para conferir`))
    aviso.append(criar('strong',a.tipo==='turno'?`${a.titulo} ${a.horario}`:a.titulo),criar('p',a.mensagem))
    if(a.tipo==='expediente'&&Array.isArray(a.trabalhos)){
      const lista=criar('ul');lista.className='lembrete-expediente-lista'
      for(const t of a.trabalhos){
        if(!Number.isSafeInteger(Number(t.numero_corte))||Number(t.numero_corte)<=0)continue
        const item=criar('li'),descricao=criar('span',`${t.mesa} · Corte ${t.numero_corte} · ${t.operador}${t.atividade==='RISCO'?' · Preparando risco':''} · ${String(t.data).split('-').reverse().join('/')}`)
        const link=criar('a','Abrir lançamento');link.href=`index.html?corte=${encodeURIComponent(t.numero_corte)}`;link.setAttribute('aria-label',`Abrir lançamento do corte ${t.numero_corte} nesta aba`)
        link.addEventListener('click',async e=>{
          if(!abrirCorteAviso||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
          e.preventDefault();if(abrindoCorte)return
          abrindoCorte=true
          try{await abrirCorteAviso(String(t.numero_corte))}finally{abrindoCorte=false}
        })
        item.append(descricao,link);lista.append(item)
      }
      aviso.append(lista)
    }
    const acoes=criar('div');acoes.className='lembrete-turno-acoes'
    if(a.tipo==='turno'){
      const ver=criar('a','Ver mesas');ver.href='index.html#painelMesas'
      ver.addEventListener('click',e=>{const mesas=document.getElementById('painelMesas');if(!mesas)return;e.preventDefault();if(document.body.classList.contains('home-em-corte'))document.querySelector('.home-voltar')?.click();requestAnimationFrame(()=>{mesas.scrollIntoView({behavior:'instant',block:'center'});mesas.setAttribute('tabindex','-1');mesas.focus({preventScroll:true})})})
      acoes.append(ver)
    }
    const fechar=criar('button',a.tipo==='turno'?'Fechar':'Entendi');fechar.type='button';fechar.addEventListener('click',()=>{gravar('fechados',a.id);renderizar(true)});acoes.append(fechar)
    if(a.som){
      const som=criar('button',p.som&&somAvisosLiberado()?'Silenciar neste PC':'Ativar som');som.type='button'
      som.addEventListener('click',async()=>{
        if(preferencias().som&&somAvisosLiberado()){gravar(null,null,false);renderizar(true);return}
        som.disabled=true
        const liberado=await liberarSomAvisos()
        if(liberado){gravar(null,null,true);tocar(a);renderizar(true)}
        else {som.textContent='Som bloqueado pelo navegador';som.disabled=false}
      });acoes.append(som)
    }
    aviso.append(acoes);document.body.append(aviso);tocar(a)
  }
  async function carregar(){
    if(carregando||document.visibilityState==='hidden')return
    carregando=true
    try {
      const resposta=await apiGet('/avisos')
      if(!resposta?.configuracao||!Array.isArray(resposta.ativos))return
      dados=resposta;recebidoEm=Date.now()
      if(simulacao){const horario=parametros.get('turno')==='0730'?'07:30':'06:00';dados={...dados,ativos:[{id:'simulacao',tipo:'turno',horario,titulo:dados.configuracao.titulo,mensagem:dados.configuracao.descricao,som:dados.configuracao.som}]}}
      renderizar()
    }catch{
      // Um aviso já recebido só permanece até o fim da validade, mesmo sem rede.
      renderizar()
    }finally{carregando=false}
  }
  async function interagir(e){
    if(e?.target?.closest?.('.lembrete-turno-acoes'))return
    if(preferencias().som===false||somAvisosLiberado())return
    const versao=geracao
    if(await liberarSomAvisos()){if(versao===geracao&&aviso)renderizar(true)}
  }
  document.addEventListener('pointerdown',interagir,{passive:true})
  document.addEventListener('keydown',interagir)
  setInterval(carregar,15000)
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='hidden'){renderizar();carregar()}})
  window.addEventListener('focus',()=>{renderizar();carregar()})
  window.addEventListener('avisos-atualizados',carregar)
  window.addEventListener('storage',e=>{if(e.key===chave||e.key===null)renderizar(true)})
  carregar()
}
