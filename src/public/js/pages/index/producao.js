import { registrarProducaoConferida, descreverProducao } from "./duplicidade-producao.js"
import { apiPost } from "../../core/api.js"
import { dadosTrabalho, limparTrabalho, atualizarTrabalhos } from "./trabalhos.js"
import { validarFolhas } from "../../utils/validations.js"
import { marcarErroCampo, limparErroCampo } from "../../core/erros-campos.js"
import { salvarRascunhoGrupo, limparRascunhoGrupo, versaoRascunho, atualizarBaseProducaoRascunho } from "./rascunho.js"

import {
  mostrarToast,
  definirCarregamento
} from "../../core/ui.js"

import {
  renderizarStatus,
  desabilitarProducao
} from "./ui-corte.js"

import {
  carregarHistorico
} from "./historico.js"

import {
  carregarCortesEmAndamento
} from "./cortes.js"


const camposProducao =
  [
    "data",
    "turno",
    "operador",
    "operadorOutro",
    "horaInicio",
    "horaFim",
    "folhaParouInput",
    "statusProducao",
    "riscoPronto"
  ]
let salvandoProducao=false

function ocultarDuplicidade(){
  const aviso=document.getElementById("alertaDuplicidadeProducao")
  if(aviso)aviso.hidden=true
}

function mostrarDuplicidade(registros){
  const aviso=document.getElementById("alertaDuplicidadeProducao"),lista=document.getElementById("listaDuplicidadeProducao")
  if(!aviso||!lista)return
  lista.replaceChildren()
  for(const registro of registros){const li=document.createElement("li");li.textContent=descreverProducao(registro);lista.append(li)}
  aviso.hidden=false
}


function obterCampo(id) {
  return document.getElementById(id)
}


function limparCampoInvalido(campo) {
  limparErroCampo(campo)
  campo
    ?.closest(".form-group")
    ?.classList
    .remove("campo-invalido")
}


function limparErrosValidacaoProducao() {
  camposProducao.forEach((id) => {
    limparCampoInvalido(
      obterCampo(id)
    )
  })
}


function marcarCamposObrigatorios(ids) {
  limparErrosValidacaoProducao()

  const mensagens={data:"Informe a data da produção.",turno:"Selecione o turno.",operador:"Selecione o operador.",operadorOutro:"Informe o nome do operador.",horaInicio:"Informe o horário inicial.",horaFim:"Informe o horário final.",folhaParouInput:"Informe a folha final.",statusProducao:"Selecione o status da produção."}
  ids.forEach((id) => {
    marcarErroCampo(id,mensagens[id]??"Preencha este campo.",{focar:false})
    obterCampo(id)
      ?.closest(".form-group")
      ?.classList
      .add("campo-invalido")
  })

  obterCampo(ids[0])
    ?.focus()
}


function obterCamposInvalidos({
  data,
  turno,
  operadorSelecionado,
  operador,
  horaInicio,
  horaFim,
  folhaParou,
  status
}) {
  const camposInvalidos = []

  if (!data) camposInvalidos.push("data")

  if (!turno) camposInvalidos.push("turno")

  if (!operadorSelecionado) {
    camposInvalidos.push("operador")
  } else if (
    operadorSelecionado === "OUTRO" &&
    !operador
  ) {
    camposInvalidos.push("operadorOutro")
  }

  if (!horaInicio) camposInvalidos.push("horaInicio")

  if (!horaFim) camposInvalidos.push("horaFim")

  if (!folhaParou) {
    camposInvalidos.push("folhaParouInput")
  }

  if (!status) {
    camposInvalidos.push("statusProducao")
  }

  return camposInvalidos
}


function obterHoraAtual() {
  const agora = new Date()

  const horas =
    String(
      agora.getHours()
    ).padStart(2, "0")

  const minutos =
    String(
      agora.getMinutes()
    ).padStart(2, "0")

  return `${horas}:${minutos}`
}


function preencherHorarioAtual(idCampo) {
  const campo =
    obterCampo(idCampo)

  if (
    !campo ||
    campo.disabled
  ) {
    return
  }

  campo.value =
    obterHoraAtual()

  limparCampoInvalido(campo)
  salvarRascunhoGrupo("producao")
}


// ========================================
// REGISTRAR PRODUÇÃO
// ========================================

export async function salvarProducao() {
  if(salvandoProducao)return
  const botaoSalvar =
    document.getElementById("salvarProducao")

  const numeroCorte =
    document.getElementById("numeroCorte").value

  const data =
    document.getElementById("data").value

  const turno =
    document.getElementById("turno").value

  const operadorSelecionado =
    document.getElementById("operador").value

  let operador =
    operadorSelecionado

  if (operador === "OUTRO") {
    operador =
      document
        .getElementById("operadorOutro")
        .value
        .trim()
  }

  const horaInicio =
    document.getElementById("horaInicio").value

  const horaFim =
    document.getElementById("horaFim").value

  const folhaInicio =
    document.getElementById("folhaInicio").value

  const risco=obterCampo('secaoProducao')?.dataset.atividade==='RISCO'

  const folhaParou =
    risco?folhaInicio:document.getElementById("folhaParouInput").value

  const status =
    risco?'EM PRODUÇÃO':document.getElementById("statusProducao").value


  // ========================================
  // VALIDAÇÃO
  // ========================================

  limparErrosValidacaoProducao()

  if (!numeroCorte) {
    mostrarToast(
      "Selecione um corte antes de registrar a produção.",
      "atencao",
      "Corte obrigatório"
    )

    document
      .getElementById("numeroCorte")
      ?.focus()

    return
  }


  const trabalho=dadosTrabalho()
  const riscoPronto=risco&&obterCampo('riscoPronto')?.value==='SIM'
  if(!trabalho.trabalho_id){
    mostrarToast("Assuma o corte e confirme o horário de início antes de registrar a produção.","atencao","Confirme o início")
    document.getElementById("painelAssumirCorte")?.scrollIntoView({behavior:"smooth",block:"center"})
    return
  }

  const camposInvalidos =
    obterCamposInvalidos({
      data,
      turno,
      operadorSelecionado,
      operador,
      horaInicio,
      horaFim,
      folhaParou,
      status
    })

  if (camposInvalidos.length > 0) {
    marcarCamposObrigatorios(
      camposInvalidos
    )

    mostrarToast(
      "Preencha os campos destacados antes de salvar.",
      "atencao",
      "Campos obrigatórios"
    )

    return
  }


  const erroFolhas = validarFolhas(folhaInicio, folhaParou)
  if (erroFolhas) {
    marcarCamposObrigatorios(["folhaParouInput"])
    marcarErroCampo("folhaParouInput",erroFolhas)
    mostrarToast(erroFolhas, "atencao", "Folhas inválidas")
    return
  }

  const producao = {
    ...trabalho,
    data,
    numero_corte: Number(numeroCorte),
    turno,
    operador,
    hora_inicio: horaInicio,
    hora_fim: horaFim,
    folha_inicio: Number(folhaInicio),
    folha_parou: Number(folhaParou),
    status
  }

  let producaoBloqueada = false
  const versao = versaoRascunho("producao", numeroCorte)
  const capturados=Object.fromEntries([...camposProducao,"folhaInicio","numeroCorte"].map(id=>[id,obterCampo(id)?.value]))
  const aindaAtual=()=>Object.entries(capturados).every(([id,valor])=>obterCampo(id)?.value===valor)
  salvandoProducao=true

  try {
    definirCarregamento(
      botaoSalvar,
      true,
      "Salvar produção",
      "Salvando turno..."
    )


    if(riscoPronto){
      await apiPost(`/cortes/${numeroCorte}/trabalhos/${trabalho.trabalho_id}/comecar-corte`,{versao:trabalho.trabalho_versao,data,hora_inicio:horaFim})
      limparRascunhoGrupo('producao',numeroCorte,versao)
      if(obterCampo('numeroCorte').value===numeroCorte){
        limparTrabalho();limparFormularioProducao();await atualizarTrabalhos()
        await carregarHistorico(numeroCorte)
      }
      await carregarCortesEmAndamento()
      mostrarToast('Turno de risco salvo no histórico. O corte começou no horário final informado.','sucesso','Risco concluído')
      return
    }
    const salvo = await registrarProducaoConferida(producao,{aindaAtual,aoEncontrar:mostrarDuplicidade})
    if(!salvo)return
    limparRascunhoGrupo("producao", numeroCorte, versao)
    atualizarBaseProducaoRascunho(numeroCorte, salvo.id)
    if(obterCampo("numeroCorte").value!==numeroCorte)return
    const formularioInalterado=aindaAtual()
    limparTrabalho()
    await atualizarTrabalhos()
    if(obterCampo("numeroCorte").value!==numeroCorte)return
    ocultarDuplicidade()

    // ========================================
    // AVISO DE SUCESSO
    // ========================================

    mostrarToast(
      status === "FINALIZADO"
        ? "Agora cadastre e confirme os PIs cortados."
        : risco?"Turno de risco salvo no histórico. A próxima pessoa poderá assumir e continuar a preparação.":"Produção do turno registrada.",

      "sucesso",

      status === "FINALIZADO"
        ? "Produção finalizada"
        : risco?"Risco registrado":"Produção salva",

      6000
    )


    // ========================================
    // ATUALIZAR TELA
    // ========================================

    document.getElementById("folhaInicio").value =
      folhaParou

    document.getElementById("folhaParou").textContent =
      folhaParou

    renderizarStatus(status)

    if(formularioInalterado)limparFormularioProducao()


    await carregarHistorico(numeroCorte)

    await carregarCortesEmAndamento()


    // ========================================
    // CORTE FINALIZADO
    // ========================================

    if (status === "FINALIZADO") {
      const blocoItens =
        document.getElementById("blocoItensCorte")

      blocoItens.style.display = "block"

      desabilitarProducao()

      producaoBloqueada = true

      blocoItens.scrollIntoView({
        behavior: "smooth",
        block: "start"
      })
    }

  } catch (erro) {
    if (erro.status === 409 && erro.codigo !== "PRODUCAO_SEMELHANTE" && obterCampo("numeroCorte").value===numeroCorte) {
      renderizarStatus("FINALIZADO")
      desabilitarProducao("FINALIZADO")
      producaoBloqueada = true
      await carregarCortesEmAndamento()
    }

    console.error(
      "Erro ao salvar produção:",
      erro
    )

    mostrarToast(
      erro.message ||
        "Não foi possível conectar ao servidor.",
      "erro",
      "Erro no lançamento",
      7000
    )

  } finally {
    salvandoProducao=false
    if(obterCampo("numeroCorte").value!==numeroCorte){
      botaoSalvar.textContent=botaoSalvar.dataset.textoOriginal||"Salvar produção"
      return
    }
    if (
      producaoBloqueada
    ) {
      botaoSalvar.textContent =
        botaoSalvar.dataset.textoOriginal ||
        "Salvar produção"

      return
    }

    definirCarregamento(
      botaoSalvar,
      false,
      obterCampo('secaoProducao')?.dataset.atividade==='RISCO'?'Salvar turno de risco':"Salvar produção"
    )
    botaoSalvar.textContent=obterCampo('secaoProducao')?.dataset.atividade==='RISCO'?'Salvar turno de risco':'Salvar produção'
  }
}


// ========================================
// LIMPAR FORMULÁRIO
// ========================================

function limparFormularioProducao({
  limparTurno = false
} = {}) {
  limparErrosValidacaoProducao()

  if (limparTurno) {
    document.getElementById("turno").value = ""
  }

  document.getElementById("folhaParouInput").value = ""

  document.getElementById("horaInicio").value = ""

  document.getElementById("horaFim").value = ""

  document.getElementById("operador").value = ""

  document.getElementById("operadorOutro").value = ""

  document.getElementById(
    "operadorOutro"
  ).style.display = "none"

  document.getElementById(
    "statusProducao"
  ).value = ""
}


// ========================================
// OPERADOR "OUTRO"
// ========================================

function configurarOperadorOutro() {
  const selectOperador =
    document.getElementById("operador")

  const inputOperadorOutro =
    document.getElementById("operadorOutro")

  selectOperador.addEventListener(
    "change",
    () => {
      inputOperadorOutro.style.display =
        selectOperador.value === "OUTRO"
          ? "block"
          : "none"

      if (selectOperador.value !== "OUTRO") {
        inputOperadorOutro.value = ""
        limparCampoInvalido(
          inputOperadorOutro
        )
      }

      limparCampoInvalido(
        selectOperador
      )
    }
  )
}


// ========================================
// STATUS DA PRODUÇÃO
// ========================================

function configurarStatus() {
  const selectStatus =
    document.getElementById("statusProducao")

  const blocoItens =
    document.getElementById("blocoItensCorte")

  selectStatus.addEventListener(
    "change",
    () => {
      // Os PIs só aparecem depois
      // que a produção FINALIZADA for salva.
      blocoItens.style.display = "none"

      limparCampoInvalido(
        selectStatus
      )
    }
  )
}


function configurarBotoesHorario() {
  const botaoHoraInicio =
    document.getElementById(
      "preencherHoraInicio"
    )

  const botaoHoraFim =
    document.getElementById(
      "preencherHoraFim"
    )

  botaoHoraInicio
    ?.addEventListener(
      "click",
      () => preencherHorarioAtual(
        "horaInicio"
      )
    )

  botaoHoraFim
    ?.addEventListener(
      "click",
      () => preencherHorarioAtual(
        "horaFim"
      )
    )
}


function configurarLimparProducao() {
  const botaoLimpar =
    document.getElementById(
      "limparProducao"
    )

  botaoLimpar
    ?.addEventListener(
      "click",
      () => {
        limparTrabalho()
        limparFormularioProducao({
          limparTurno: true
        })
        limparRascunhoGrupo("producao")

        mostrarToast(
          "Campos do lançamento atual limpos.",
          "info",
          "Lançamento limpo"
        )
      }
    )
}


function configurarValidacaoProducao() {
  camposProducao.forEach((id) => {
    const campo =
      obterCampo(id)

    if (!campo) {
      return
    }

    const limparErro = () => {
      limparCampoInvalido(campo)
      ocultarDuplicidade()
    }

    campo.addEventListener(
      "input",
      limparErro
    )

    campo.addEventListener(
      "change",
      limparErro
    )
  })
}


// ========================================
// INICIALIZAÇÃO
// ========================================

export function inicializarProducao() {
  document.getElementById("conferirHistoricoDuplicidade")?.addEventListener("click",async()=>{
    const conteudo=document.getElementById("conteudoHistorico")
    if(conteudo)conteudo.style.display="block"
    await carregarHistorico(document.getElementById("numeroCorte").value)
    const alternar=document.getElementById("alternarHistorico")
    if(alternar)alternar.textContent="Ocultar histórico"
    document.getElementById("secaoHistorico")?.scrollIntoView({behavior:"smooth",block:"start"})
  })
  const botaoSalvar =
    document.getElementById("salvarProducao")

  botaoSalvar.addEventListener(
    "click",
    salvarProducao
  )

  configurarOperadorOutro()

  configurarStatus()

  configurarBotoesHorario()

  configurarLimparProducao()

  configurarValidacaoProducao()
}
