import { apiPost } from "../../core/api.js"
import { confirmarAcao } from "../../core/confirmacao.js"
import { mostrarToast, definirCarregamento } from "../../core/ui.js"
import { carregarItensCorte } from "./itens.js"
import { carregarPisPendentes } from "./finalizados.js"
import { validarValoresItem } from "../../utils/validations.js"
import { limparRascunhoGrupo, versaoRascunho } from "./rascunho.js"

const campos=["cor","metragem_usada","sobra_metros","perda_metros","metros_faltantes","quantidade_pecas"]
const el=id=>document.getElementById(id)
const normalizar=s=>s.trim().replace(/\s+/g," ").toUpperCase()
const usada=l=>campos.some(c=>String(l[c]??'').trim()!=='')
const erroGrade=(mensagem,campo,linha)=>Object.assign(new Error(mensagem),{campo,linha})
export function calcularTotaisGrade(linhas){
  const somar=campo=>linhas.reduce((total,l)=>{const n=Number(l[campo]);return total+(Number.isFinite(n)&&n>=0?n:0)},0)
  return {cores:new Set(linhas.map(l=>normalizar(String(l.cor||''))).filter(Boolean)).size,metragem:somar('metragem_usada'),pecas:somar('quantidade_pecas')}
}

export function validarLinhasGrade(linhas,modelo,tecido) {
  if(!modelo.trim()||!tecido.trim())throw erroGrade("Informe o produto cortado e o tecido.",!modelo.trim()?'modeloItem':'tecidoItem')
  const usadas=linhas.map((l,i)=>({l,i})).filter(({l})=>usada(l))
  if(!usadas.length)throw erroGrade("Preencha pelo menos uma cor, a metragem e a quantidade de peças.",'cor',0)
  if(usadas.length>50)throw new Error("Salve no máximo 50 cores por vez.")
  const cores=new Set()
  return usadas.map(({l,i})=>{
    const cor=normalizar(String(l.cor??""))
    const faltante=['cor','metragem_usada','quantidade_pecas'].find(c=>String(l[c]??'').trim()==='')
    if(faltante)throw erroGrade(`Linha ${i+1}: informe cor, metragem e peças. Para aproveitamento, informe metragem 0.`,faltante,i)
    if(cores.has(cor))throw erroGrade(`Linha ${i+1}: a cor ${cor} está repetida. Confira antes de salvar.`,'cor',i)
    cores.add(cor)
    const erro=validarValoresItem({metragem:l.metragem_usada,sobra:l.sobra_metros||0,perda:l.perda_metros||0,faltantes:l.metros_faltantes||0,quantidade:l.quantidade_pecas})
    if(erro)throw erroGrade(`Linha ${i+1}: ${erro}`,campos.slice(1).find(c=>!Number.isFinite(Number(l[c]||0))||Number(l[c]||0)<0),i)
    return {modelo:normalizar(modelo),tecido:normalizar(tecido),cor,...Object.fromEntries(campos.slice(1).map(c=>[c,Number(l[c]||0)]))}
  })
}

export function inicializarGradePis() {
  const form=el("formItensCorte"),grade=el("gradePis"),lista=el("linhasGradePis"),estado=el("estadoGradePis")
  if(!form||!grade)return
  let numero="",ocupado=false,erroAtivo=false
  const camposComErro=new Map()
  const chave=()=>`grade-pis-v1:${numero}`
  const dados=()=>[...lista.querySelectorAll("tr")].map(tr=>Object.fromEntries([...tr.querySelectorAll("input")].map(c=>[c.name,c.value])))
  const produto=()=>el("modeloItem").value.trim()
  const tecido=()=>el("tecidoItem").value==="OUTRA"?el("tecidoOutro").value.trim():el("tecidoItem").value
  function limparErros(){
    for(const [c,anteriores] of camposComErro)for(const [atributo,valor] of Object.entries(anteriores)){
      if(valor===null)c.removeAttribute(atributo);else c.setAttribute(atributo,valor)
    }
    camposComErro.clear()
    for(const tr of lista.querySelectorAll('tr'))tr.classList.toggle('pi-linha-erro',false)
    if(erroAtivo){estado.textContent='Confira os valores e salve as cores.';erroAtivo=false}
  }
  function destacarErro(mensagem,input,linha){
    estado.textContent=mensagem;erroAtivo=true
    linha?.classList.toggle('pi-linha-erro',true)
    if(input){
      camposComErro.set(input,{'aria-invalid':input.getAttribute('aria-invalid'),'aria-describedby':input.getAttribute('aria-describedby')})
      input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby',[input.getAttribute('aria-describedby'),'estadoGradePis'].filter(Boolean).join(' '));input.focus()
    }
  }
  function atualizarGrade(){
    const totais=calcularTotaisGrade(dados()),formatar=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:6})
    if(el('totaisGradePis'))el('totaisGradePis').textContent=`${totais.cores} cor(es) · ${formatar(totais.metragem)} m · ${formatar(totais.pecas)} peças nesta grade`
    for(const [i,tr] of [...lista.querySelectorAll('tr')].entries())for(const c of tr.querySelectorAll('input')){
      c.setAttribute('aria-label',`${{cor:'Cor',metragem_usada:'Metragem',quantidade_pecas:'Peças',sobra_metros:'Sobra',perda_metros:'Perda',metros_faltantes:'Metros faltantes'}[c.name]} da linha ${i+1}`)
    }
  }
  function guardar(){
    atualizarGrade()
    if(!form.classList.contains("modo-grade"))return
    const linhas=dados(),pendente=linhas.some(l=>campos.some(c=>l[c]!==""))
    grade.dataset.pendente=String(pendente)
    if(!numero)return
    try {
      if(pendente)sessionStorage.setItem(chave(),JSON.stringify({linhas,modelo:produto(),tecido:el("tecidoItem").value,outro:el("tecidoOutro").value}))
      else sessionStorage.removeItem(chave())
    }catch { /* O cadastro permanece disponível se a memória estiver bloqueada. */ }
  }
  function adicionar(linha={}){
    if(lista.children.length>=50){estado.textContent="Limite de 50 cores por envio.";return}
    const tr=document.createElement("tr")
    const inputs={}
    campos.forEach((campo,i)=>{
      const input=document.createElement("input")
      input.name=campo;input.type=i===0?"text":"number";input.value=linha[campo]??""
      input.setAttribute("aria-label",`${["Cor","Metragem","Sobra","Perda","Metros faltantes","Peças"][i]} da linha ${lista.children.length+1}`)
      if(i===0){input.setAttribute("list","coresGradePis");input.placeholder="Digite a cor"}
      else {input.min="0";input.step="any";input.placeholder=i===1||i===5?"Obrigatório":"0"}
      input.addEventListener("input",()=>{limparErros();guardar()});inputs[campo]=input
    })
    for(const campo of ['cor','metragem_usada','quantidade_pecas']){
      const td=document.createElement('td');td.append(inputs[campo]);tr.append(td)
    }
    const celula=document.createElement('td'),grupo=document.createElement('div')
    grupo.className='pi-cor-detalhes-campos'
    for(const [campo,nome] of [['sobra_metros','Sobra (m)'],['perda_metros','Perda (m)'],['metros_faltantes','Faltantes (m)']]){
      const label=document.createElement('label'),texto=document.createElement('span');texto.textContent=nome;label.append(texto,inputs[campo]);grupo.append(label)
    }
    celula.append(grupo);tr.append(celula)
    const td=document.createElement("td"),remover=document.createElement("button")
    remover.type="button";remover.textContent="Remover";remover.className="btn-secondary"
    remover.addEventListener("click",()=>{tr.remove();limparErros();if(!lista.children.length)adicionar();guardar()})
    td.append(remover);tr.append(td);lista.append(tr)
    atualizarGrade()
    return tr
  }
  function modo(usarGrade){
    if(ocupado||el("salvarItemCorte")?.disabled)return
    form.classList.toggle("modo-grade",usarGrade)
    el("modoPiGrade").setAttribute("aria-pressed",String(usarGrade))
    el("modoPiIndividual").setAttribute("aria-pressed",String(!usarGrade))
  }
  el("modoPiGrade").addEventListener("click",()=>{
    if(el("itemEditandoId").value){mostrarToast("Salve a correção do PI antes de mudar para a grade.","atencao");return}
    if(grade.dataset.pendente==="true") {
      try {const salvo=JSON.parse(sessionStorage.getItem(chave()));if(salvo){el("modeloItem").value=salvo.modelo;el("tecidoItem").value=salvo.tecido;el("tecidoOutro").value=salvo.outro;el("tecidoOutro").style.display=salvo.tecido==="OUTRA"?"block":"none"}}catch{}
    }
    modo(true)
  })
  el("modoPiIndividual").addEventListener("click",()=>modo(false))
  el("adicionarCorPi").addEventListener("click",()=>adicionar()?.querySelector("input")?.focus())
  grade.addEventListener('keydown',e=>{
    if(e.key!=='Enter'||!e.ctrlKey||e.altKey||e.metaKey||e.isComposing||e.repeat||ocupado||!form.classList.contains('modo-grade'))return
    e.preventDefault();adicionar()?.querySelector('input')?.focus()
  })
  for(const id of ["modeloItem","tecidoItem","tecidoOutro"])el(id).addEventListener("input",()=>{limparErros();guardar()})
  for(const opcao of el("corItem").options){if(opcao.value&&opcao.value!=="OUTRA"){const o=document.createElement("option");o.value=opcao.value;el("coresGradePis").append(o)}}
  function contexto(){
    const atual=el("numeroCorteSelecionado").textContent.trim()
    if(atual===numero)return
    numero=/^\d+$/.test(atual)?atual:""
    limparErros();lista.replaceChildren();adicionar();grade.dataset.pendente="false";estado.textContent="Adicione as cores cortadas."
    el("rascunhoGradeAviso").hidden=true
    try{el("rascunhoGradeAviso").hidden=!numero||!sessionStorage.getItem(chave())}catch{}
    modo(true)
  }
  el("restaurarGradePis").addEventListener("click",()=>{
    try {
      const salvo=JSON.parse(sessionStorage.getItem(chave()))
      if(!Array.isArray(salvo?.linhas))return
      el("modeloItem").value=salvo.modelo??"";el("tecidoItem").value=salvo.tecido??"";el("tecidoOutro").value=salvo.outro??""
      el("tecidoOutro").style.display=salvo.tecido==="OUTRA"?"block":"none"
      limparErros();lista.replaceChildren();salvo.linhas.slice(0,50).forEach(adicionar);guardar();el("rascunhoGradeAviso").hidden=true
    }catch {estado.textContent="Não foi possível restaurar a grade."}
  })
  el("salvarGradePis").addEventListener("click",async()=>{
    if(ocupado||form.style.display==="none")return
    const corte=numero
    if(!corte||String(el("numeroCorte").value)!==corte){estado.textContent="Selecione o corte novamente antes de salvar.";return}
    limparErros()
    let itens
    try {itens=validarLinhasGrade(dados(),produto(),tecido())}catch(e){
      const linha=Number.isInteger(e.linha)?lista.querySelectorAll('tr')[e.linha]:null
      const campo=linha?[...linha.querySelectorAll('input')].find(c=>c.name===e.campo):el(e.campo==='tecidoItem'&&el('tecidoItem').value==='OUTRA'?'tecidoOutro':e.campo)
      destacarErro(e.message,campo,linha);return
    }
    const invalido=[...lista.querySelectorAll("input")].find(c=>c.checkValidity?.()===false)
    if(invalido){destacarErro('Confira o número informado no campo destacado.',invalido,invalido.closest?.('tr'));return}
    ocupado=true;grade.dataset.ocupado="true"
    const controles=[...form.querySelectorAll("input,select,button"),el('finalizarItensCorte')].filter(Boolean),bloqueios=controles.map(c=>c.disabled)
    controles.forEach(c=>c.disabled=true)
    const versao=versaoRascunho("item",corte)
    try {
      const confirmado=await confirmarAcao(`${itens.length} cor(es). Confira os valores antes de salvar os PIs.`,{
        titulo:`Corte ${corte} · ${produto()}`,confirmar:"Salvar cores",linhas:itens.map(i=>`${i.cor} · ${i.tecido} — ${i.quantidade_pecas} peças · ${i.metragem_usada} m usados · sobra ${i.sobra_metros} m · perda ${i.perda_metros} m · faltantes ${i.metros_faltantes} m`)
      })
      if(!confirmado||numero!==corte||String(el("numeroCorte").value)!==corte)return
      definirCarregamento(el('salvarGradePis'),true,'Salvar cores','Salvando cores...')
      estado.textContent="Salvando todas as cores…"
      await apiPost("/itens-corte/lote",{numero_corte:Number(corte),itens})
      try{sessionStorage.removeItem(`grade-pis-v1:${corte}`)}catch{}
      limparRascunhoGrupo("item",corte,versao)
      if(numero!==corte)return
      lista.replaceChildren();adicionar();grade.dataset.pendente="false";el("rascunhoGradeAviso").hidden=true
      estado.textContent=`${itens.length} PI(s) salvo(s). Adicione outro produto ou confirme os PIs abaixo.`
      mostrarToast("Cores salvas. Confira os itens e confirme os PIs para concluir.","sucesso")
      await carregarItensCorte(corte);carregarPisPendentes()
    }catch(e){estado.textContent=e.message||"Não foi possível salvar. Os valores foram mantidos."}
    finally {
      ocupado=false;grade.dataset.ocupado="false"
      definirCarregamento(el('salvarGradePis'),false,'Salvar cores')
      if(form.style.display!=="none")controles.forEach((c,i)=>c.disabled=bloqueios[i])
    }
  })
  new MutationObserver(contexto).observe(el("numeroCorteSelecionado"),{childList:true,characterData:true,subtree:true})
  contexto();modo(true)
}
