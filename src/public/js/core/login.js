const campo = id => document.getElementById(id)
const form = campo('formLogin'), senha = campo('senhaLogin'), botao = campo('entrarLogin'), erro = campo('erroLogin')
campo('mostrarSenhaLogin').addEventListener('click', () => {
  const mostrar = senha.type === 'password'
  senha.type = mostrar ? 'text' : 'password'
  campo('mostrarSenhaLogin').textContent = mostrar ? 'Ocultar' : 'Mostrar'
  campo('mostrarSenhaLogin').setAttribute('aria-pressed', String(mostrar))
})
form.addEventListener('submit', async e => {
  e.preventDefault()
  if (botao.disabled || !form.reportValidity()) return
  botao.disabled = true; botao.textContent = 'Entrando…'; erro.hidden = true
  try {
    const r = await fetch('/auth/entrar', {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({login: campo('usuarioLogin').value.trim(), senha: senha.value})})
    const dados = await r.json()
    if (!r.ok) throw new Error(dados.erro || 'Não foi possível entrar. Tente novamente.')
    try {
      const acesso = `${dados.ambiente}:${dados.login}`
      if (sessionStorage.getItem('controle-corte.acesso') !== acesso) sessionStorage.removeItem('consulta-cortes-v1')
      sessionStorage.setItem('controle-corte.acesso', acesso)
    } catch { /* O login também funciona com armazenamento local bloqueado. */ }
    location.replace('/index.html')
  } catch (e) {erro.textContent = e.message || 'Verifique a conexão e tente novamente.'; erro.hidden = false}
  finally {botao.disabled = false; botao.textContent = 'Entrar'}
})

const primeiro = campo('formPrimeiroAcesso'), abrirPrimeiro = campo('abrirPrimeiroAcesso')
if (primeiro && abrirPrimeiro) {
  const estado = campo('estadoPrimeiroAcesso'), erroPrimeiro = campo('erroPrimeiroAcesso'), salvar = campo('salvarPrimeiroAcesso')
  const voltar = () => {primeiro.hidden = true; form.hidden = false; abrirPrimeiro.hidden = false; primeiro.reset(); erroPrimeiro.hidden = true}
  abrirPrimeiro.addEventListener('click', async () => {
    if (abrirPrimeiro.disabled) return
    abrirPrimeiro.disabled = true;estado.hidden = true;erro.hidden = true
    try {
      const r = await fetch('/auth/primeiro-acesso'), dados = await r.json()
      if (!r.ok) throw new Error('Não foi possível verificar o primeiro acesso. Tente novamente.')
      if (!dados.pendente) {estado.textContent = 'O primeiro acesso não está disponível. Se a equipe já criou a senha, use essa senha para entrar.';estado.hidden = false;return}
      form.hidden = true;abrirPrimeiro.hidden = true;primeiro.hidden = false;campo('codigoAtivacaoEquipe').focus()
    } catch (e) {estado.textContent = e.message;estado.hidden = false}
    finally {abrirPrimeiro.disabled = false}
  })
  campo('voltarLogin').addEventListener('click', () => {if (!salvar.disabled) voltar()})
  primeiro.addEventListener('submit', async e => {
    e.preventDefault()
    if (salvar.disabled || !primeiro.reportValidity()) return
    erroPrimeiro.hidden = true
    const nova = campo('novaSenhaEquipe').value
    if (nova !== campo('confirmarSenhaEquipe').value) {erroPrimeiro.textContent = 'As senhas não coincidem. Repita a mesma senha.';erroPrimeiro.hidden = false;return}
    salvar.disabled = true;salvar.textContent = 'Criando…';campo('voltarLogin').disabled = true
    try {
      const r = await fetch('/auth/primeiro-acesso', {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({codigo: campo('codigoAtivacaoEquipe').value, senha: nova, confirmacao: campo('confirmarSenhaEquipe').value})})
      const dados = await r.json()
      if (!r.ok) throw new Error(dados.erro || 'Não foi possível criar a senha. Tente novamente.')
      voltar();abrirPrimeiro.hidden = true;campo('usuarioLogin').value = 'equipe';senha.value = '';senha.focus()
      estado.textContent = 'Senha compartilhada criada! Entre como equipe com a nova senha. Nos outros computadores, use esse mesmo acesso.';estado.hidden = false
    } catch (e) {erroPrimeiro.textContent = e.message;erroPrimeiro.hidden = false}
    finally {salvar.disabled = false;salvar.textContent = 'Criar senha';campo('voltarLogin').disabled = false}
  })
}
