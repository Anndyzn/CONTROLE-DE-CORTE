export function definirCarregamento(
  botao,
  carregando,
  textoOriginal = "Salvar",
  textoEmAndamento = "Aguarde..."
) {
  if (!botao) return

  if (carregando) {
    botao.disabled = true
    if (botao.dataset.carregando !== '1') {
      botao.dataset.textoOriginal = botao.textContent
      botao.dataset.larguraAnterior = botao.style.minWidth
      const largura = botao.getBoundingClientRect().width
      if (largura > 0) botao.style.minWidth = `${largura}px`
    }
    botao.dataset.carregando = '1'
    botao.setAttribute('aria-busy', 'true')

    botao.textContent = textoEmAndamento
  } else {
    botao.disabled = false

    botao.textContent =
      botao.dataset.textoOriginal ||
      textoOriginal
    if (botao.dataset.carregando === '1') botao.style.minWidth = botao.dataset.larguraAnterior || ''
    delete botao.dataset.carregando
    delete botao.dataset.textoOriginal
    delete botao.dataset.larguraAnterior
    botao.setAttribute('aria-busy', 'false')
  }
}


const notificacoesAtivas=new Map()
export function mostrarToast(
  mensagem,
  tipo = "info",
  titulo = "",
  duracao = 4000
) {
  const container =
    document.getElementById("toastContainer")

  if (!container) {
    console.warn(
      "toastContainer não encontrado"
    )

    return
  }

  const configuracoes = {
    sucesso: {
      titulo: "Sucesso",
      icone: "✓"
    },

    erro: {
      titulo: "Erro",
      icone: "!"
    },

    atencao: {
      titulo: "Atenção",
      icone: "!"
    },

    info: {
      titulo: "Informação",
      icone: "i"
    }
  }

  const configuracao =
    configuracoes[tipo] ||
    configuracoes.info

  const chave=JSON.stringify([tipo,titulo||configuracao.titulo,String(mensagem)])
  const existente=notificacoesAtivas.get(chave)
  if(existente&&container.contains(existente.toast)){existente.renovar();return}
  if(existente)existente.remover()
  while(notificacoesAtivas.size>=3)notificacoesAtivas.values().next().value.remover()

  const toast =
    document.createElement("div")

  toast.className =
    `toast toast-${tipo}`

  toast.innerHTML = `
    <div class="toast-icone">
      ${configuracao.icone}
    </div>

    <div class="toast-conteudo">
      <strong class="toast-titulo">
      </strong>

      <span class="toast-mensagem">
      </span>
    </div>

    <button
      type="button"
      class="toast-fechar"
      aria-label="Fechar notificação"
    >
      ×
    </button>
  `
  toast.querySelector('.toast-titulo').textContent=titulo||configuracao.titulo
  toast.querySelector('.toast-mensagem').textContent=String(mensagem)
  toast.setAttribute('role',tipo==='erro'||tipo==='atencao'?'alert':'status')
  let timer
  const remover=()=>{clearTimeout(timer);toast.remove();if(notificacoesAtivas.get(chave)?.toast===toast)notificacoesAtivas.delete(chave)}

  const fecharToast = () => {
    if (
      toast.classList.contains("saindo")
    ) {
      return
    }

    toast.classList.add("saindo")
    clearTimeout(timer)
    if(notificacoesAtivas.get(chave)?.toast===toast)notificacoesAtivas.delete(chave)

    setTimeout(() => {
      remover()
    }, 220)
  }

  toast
    .querySelector(".toast-fechar")
    .addEventListener(
      "click",
      fecharToast
    )

  container.appendChild(toast)

  const renovar=()=>{clearTimeout(timer);timer=setTimeout(fecharToast,duracao)}
  notificacoesAtivas.set(chave,{toast,renovar,remover});renovar()
}
