export function inicializarAbasDetalhesConsulta(){
  const abas=[['abaResumoConsulta','dashboardCorte'],['abaProducaoConsulta','painelProducaoConsulta'],['abaPisConsulta','painelPisConsulta']]
  let ultimoCorte=null
  function selecionar(indice,focar=false){
    for(const [i,[id,painel]] of abas.entries()){
      const botao=document.getElementById(id);botao.setAttribute('aria-selected',String(i===indice));botao.tabIndex=i===indice?0:-1
      document.getElementById(painel).hidden=i!==indice
      if(focar&&i===indice)botao.focus()
    }
  }
  abas.forEach(([id],i)=>{
    const b=document.getElementById(id);b.addEventListener('click',()=>selecionar(i))
    b.addEventListener('keydown',e=>{
      const proxima=e.key==='ArrowRight'?(i+1)%3:e.key==='ArrowLeft'?(i+2)%3:e.key==='Home'?0:e.key==='End'?2:null
      if(proxima!==null){e.preventDefault();selecionar(proxima,true)}
    })
  })
  document.addEventListener('consulta-corte-aberto',e=>{if(String(e.detail)!==ultimoCorte){ultimoCorte=String(e.detail);selecionar(0)}})
  selecionar(0)
}
