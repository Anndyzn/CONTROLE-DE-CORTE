import {inicializarRiscoUI} from './risco-ui.js'
import {definirAberturaCorteAviso} from '../../core/avisos-recebimento.js'
import {abrirCortePeloAviso} from './navegacao-aviso.js'
import {
  inicializarCortes,
  carregarCortesEmAndamento,
  buscarCorte
} from "./cortes.js"

import {
  inicializarProducao
} from "./producao.js"

import {
  inicializarItens
} from "./itens.js"

import {
  desabilitarProducao
} from "./ui-corte.js"

import {
  inicializarRealtime
} from "../../core/realtime.js"

import {
  inicializarHistoricoUI
} from "./historico.js"
import { inicializarResumoFinalizados } from "./finalizados.js"
import { inicializarRascunhos } from "./rascunho.js"
import { inicializarTabelasResponsivas } from "../../core/tabelas.js"
import { inicializarSugestoesNomes } from "./nomes.js"
import { inicializarVinculosPIs } from "./vinculos.js"
import { inicializarGradePis } from "./grade-pis.js"
import { inicializarTrabalhos,limparTrabalho,atualizarTrabalhos } from "./trabalhos.js"
import { inicializarResumoProducao } from "./resumo-producao.js"
import { inicializarManualCorte } from "./manual-corte.js"


async function iniciarPagina() {
  inicializarTabelasResponsivas()
  console.log(
    "🚀 Inicializando Controle de Corte"
  )


  // ========================================
  // CORTES
  // ========================================

  

  inicializarCortes()
  inicializarResumoFinalizados(buscarCorte)


  // ========================================
  // PRODUÇÃO
  // ========================================

inicializarProducao()

// Começa bloqueado até selecionar um corte
desabilitarProducao("SEM_CORTE")


  // ========================================
  // PIs
  // ========================================

  inicializarItens()
  inicializarGradePis()

  inicializarHistoricoUI()
  inicializarRascunhos(buscarCorte)
  inicializarSugestoesNomes()
  inicializarVinculosPIs()
  inicializarTrabalhos({buscarCorte,carregarCortesEmAndamento})
  inicializarRiscoUI({aoIniciar:async numero=>{limparTrabalho();await buscarCorte(numero);await atualizarTrabalhos();await carregarCortesEmAndamento()}})
  inicializarResumoProducao()
  inicializarManualCorte()
  definirAberturaCorteAviso(numero=>abrirCortePeloAviso(numero,buscarCorte))


  // ========================================
  // DADOS INICIAIS
  // ========================================

  await carregarCortesEmAndamento({
    mostrarCarregamento: true
  })


  // ========================================
  // TEMPO REAL
  // ========================================

  inicializarRealtime()
  // Nas outras telas, o link do lembrete abre o corte nesta mesma aba.
  const corteAviso=new URLSearchParams(window.location.search).get('corte')
  if(corteAviso&&/^[1-9]\d{0,9}$/.test(corteAviso))await buscarCorte(corteAviso)



  console.log(
    "✅ Controle de Corte inicializado"
  )
}


document.addEventListener(
  "DOMContentLoaded",
  iniciarPagina
)
