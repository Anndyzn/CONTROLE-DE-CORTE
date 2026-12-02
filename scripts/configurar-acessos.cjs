// Executado no terminal local. Senhas não aparecem na tela nem nos argumentos.
const fs = require('node:fs'), path = require('node:path'), readline = require('node:readline')
const {criarHashSenha} = require('../dist/services/senhas')
function segredo(titulo) {
  if (!process.stdin.isTTY) throw new Error('Execute este comando em um terminal interativo.')
  return new Promise((resolve, reject) => {
    process.stdout.write(titulo)
    let valor = ''
    readline.emitKeypressEvents(process.stdin); process.stdin.setRawMode(true); process.stdin.resume()
    const encerrar = () => {process.stdin.removeListener('keypress', tecla);process.stdin.setRawMode(false);process.stdin.pause();process.stdout.write('\n')}
    const tecla = (texto, key = {}) => {
      if (key.ctrl && key.name === 'c') {encerrar();return reject(new Error('Configuração cancelada.'))}
      if (key.name === 'return' || key.name === 'enter') {encerrar();return resolve(valor)}
      if (key.name === 'backspace') {valor = valor.slice(0,-1);return}
      if (!key.ctrl && !key.meta && texto && !/[\x00-\x1f\x7f]/.test(texto)) valor += texto
    }
    process.stdin.on('keypress', tecla)
  })
}
async function main() {
  const destino = path.resolve('.auth.local.json')
  const existe = fs.existsSync(destino)
  if (existe && !process.argv.includes('--redefinir')) throw new Error('Os acessos já estão configurados. Para trocar as senhas: npm run auth:setup -- --redefinir')
  console.log('Defina um código de ativação para a equipe e senhas para admin e teste, com pelo menos 6 caracteres. A digitação fica oculta.')
  const hashes = {}, anteriores = []
  for (const login of ['equipe','admin','teste']) {
    const senha = await segredo(login === 'equipe' ? 'Código de ativação da equipe (entregue à equipe): ' : `Senha de ${login}: `)
    const confirmar = await segredo('Repita a senha: ')
    if (senha !== confirmar) throw new Error('As senhas não coincidem. Nada foi alterado.')
    if (anteriores.includes(senha)) throw new Error('Use uma senha diferente em cada conta. Nada foi alterado.')
    const hash = await criarHashSenha(senha)
    hashes[login] = login === 'equipe' ? {ativacao: hash} : hash;anteriores.push(senha)
  }
  const temporario = destino + '.tmp'
  fs.writeFileSync(temporario, JSON.stringify(hashes), {mode: 0o600})
  fs.renameSync(temporario, destino)
  console.log('Acessos configurados. Somente os hashes foram salvos em .auth.local.json (ignorado pelo Git).')
  console.log('No Render, use o conteúdo desse arquivo na variável AUTH_CREDENTIALS antes do próximo deploy.')
  console.log('Ao trocar as senhas, reinicie o servidor para encerrar as sessões anteriores.')
  console.log('A equipe escolherá sua própria senha na tela Primeiro acesso, usando o código uma única vez.')
}
main().catch(e => {console.error(e.message);process.exitCode=1})
