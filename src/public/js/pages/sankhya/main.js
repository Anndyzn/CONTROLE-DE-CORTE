import { apiGet } from "../../core/api.js"
import { mostrarToast } from "../../core/ui.js"
import { inicializarNomenclaturasSankhya } from "./nomenclaturas.js"
import { mostrarCodigosCorte, limparCodigosCorte } from "./codigos.js"
import { inicializarAcompanhamentoSankhya } from "../../core/acompanhamento-sankhya.js"
import { inicializarProximoPendente } from "./proximo.js"

const el = id => document.getElementById(id)
inicializarAcompanhamentoSankhya()
let dados = null, ocupado = false, catalogoPromise
inicializarProximoPendente(()=>dados?.corte.numero,numero=>{window.location.href=`sankhya.html?corte=${numero}`})
function catalogo() {
  if (!catalogoPromise) catalogoPromise = apiGet("/sankhya/catalogo").catch(erro => {catalogoPromise = null; throw erro})
  return catalogoPromise
}
async function copiar(valor) {
  try {
    await navigator.clipboard.writeText(valor)
    el("copiaManualSankhya").hidden = true
    mostrarToast("Código copiado. Cole no Sankhya.", "sucesso")
  } catch {
    el("copiaManualSankhya").hidden = false
    el("textoCopiaSankhya").value = valor
    el("textoCopiaSankhya").focus(); el("textoCopiaSankhya").select()
    mostrarToast("Copie o código selecionado com Ctrl+C.", "info")
  }
}
async function atualizarProdutos() {
  if (dados) await mostrarCodigosCorte(dados, await catalogo(), copiar)
}
async function buscar(numero) {
  if (ocupado) return
  ocupado = true
  const tentar = el('tentarCorteSankhya')
  if (tentar) { tentar.disabled = true; tentar.hidden = true }
  dados = null; limparCodigosCorte(); el("copiaManualSankhya").hidden = true
  if(el("editarVinculosCorteSankhya"))el("editarVinculosCorteSankhya").hidden=true
  el("estadoSankhya").textContent = "Consultando corte..."
  el("estadoSankhya").hidden = false
  try {
    const [corte, produtos] = await Promise.all([
      apiGet(`/sankhya/cortes/${encodeURIComponent(numero)}/vinculos`),
      catalogo()
    ])
    dados = corte
    const editar=el("editarVinculosCorteSankhya")
    if(editar){editar.href=`sankhya.html?corte=${dados.corte.numero}&vincular=${encodeURIComponent(dados.corte.produto)}`;editar.hidden=false}
    await mostrarCodigosCorte(dados, produtos, copiar)
    el("estadoSankhya").textContent = `Corte ${dados.corte.numero} — ${dados.corte.produto}`
  } catch (erro) {
    dados = null; limparCodigosCorte()
    if(el("editarVinculosCorteSankhya"))el("editarVinculosCorteSankhya").hidden=true
    el("estadoSankhya").textContent = erro.message
    mostrarToast(erro.message, "erro")
  } finally { ocupado = false; if (tentar) { tentar.disabled = false; tentar.hidden = Boolean(dados) } }
}
if (document.documentElement?.dataset?.perfil !== 'equipe') inicializarNomenclaturasSankhya(catalogo, () => { atualizarProdutos().catch(erro=>mostrarToast(erro.message,"erro")) })
const numeroInicial = new URLSearchParams(window.location?.search ?? "").get("corte")
el('tentarCorteSankhya')?.addEventListener('click', () => buscar(numeroInicial))
if (numeroInicial && /^[1-9]\d{0,9}$/.test(numeroInicial) && Number(numeroInicial)<=2147483647) {
  buscar(numeroInicial)
}
