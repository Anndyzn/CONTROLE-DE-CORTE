function iniciar() {
  const rodape = document.querySelector('.sidebar-rodape')
  if (!rodape) return
  const ambiente = document.documentElement.dataset.ambiente
  const admin = document.documentElement.dataset.perfil === 'admin'
  if(!admin){const corrigir=document.getElementById('corrigirInicioConfirmado');if(corrigir)corrigir.textContent='Corrigir horário de início'}
  const nome = document.createElement('strong'), sair = document.createElement('button'), estado = document.createElement('span')
  nome.textContent = admin ? 'Administrador' : ambiente === 'teste' ? 'Teste' : 'Equipe'
  sair.type = 'button'; sair.textContent = 'Sair'; sair.className = 'acesso-sair'
  estado.setAttribute('role', 'status')
  rodape.replaceChildren(nome, sair, estado)
  let expirou = false
  document.addEventListener('sessao-expirada', () => {
    if (expirou) return
    expirou = true
    const aviso = document.createElement('div'), entrar = document.createElement('a')
    aviso.className = 'acesso-sessao-expirada';aviso.setAttribute('role', 'alert')
    aviso.append(document.createTextNode('Sua sessão terminou. O que você digitou continua nesta tela. '))
    entrar.href = '/login.html';entrar.target = '_blank';entrar.rel = 'noopener noreferrer';entrar.textContent = 'Entrar novamente'
    aviso.append(entrar);document.body.prepend(aviso)
  })
  if (ambiente === 'teste') {
    const aviso = document.createElement('div'); aviso.className = 'acesso-ambiente-teste'
    aviso.textContent = 'AMBIENTE DE TESTES · Os lançamentos daqui não alteram a produção.'
    document.querySelector('body > .container')?.prepend(aviso)
  }
  sair.addEventListener('click', async () => {
    if (sair.disabled) return
    sair.disabled = true; estado.textContent = 'Saindo…'
    try {
      const r = await fetch('/auth/sair', {method: 'POST'})
      if (!r.ok) throw new Error()
      try {sessionStorage.clear();localStorage.removeItem('controle-corte:responsavel-admin')} catch {}
      location.assign('/login.html')
    } catch {estado.textContent = 'Não foi possível sair. Tente novamente.'; sair.disabled = false}
  })
  // Voltar do navegador não deve reexibir uma página de uma sessão encerrada.
  let verificando = false
  async function verificar(retorno = false) {
    if (verificando) return
    verificando = true
    try {
      const r = await fetch('/auth/sessao')
      if (!r.ok) {if (retorno) location.replace('/login.html');else document.dispatchEvent(new Event('sessao-expirada'));return}
      const dados = await r.json()
      if (dados.login !== document.documentElement.dataset.login || dados.perfil !== document.documentElement.dataset.perfil || dados.ambiente !== ambiente) {location.reload();return}
      document.querySelector('.acesso-sessao-expirada')?.remove();expirou = false
    } catch {if (retorno) location.reload()}
    finally {verificando = false}
  }
  window.addEventListener('pageshow', e => {if(e.persisted) verificar(true)})
  window.addEventListener('focus', () => verificar())
}
// Módulos no head executam com readyState=interactive, antes do layout terminar.
if (document.readyState !== 'complete') document.addEventListener('DOMContentLoaded', iniciar, {once: true})
else iniciar()
