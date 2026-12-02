import {randomBytes, scrypt, timingSafeEqual} from 'crypto'

function derivar(senha: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => scrypt(senha, salt, 64,
    {N: 65536, r: 8, p: 2, maxmem: 128 * 1024 * 1024}, (erro, chave) => erro ? reject(erro) : resolve(chave)))
}
export function hashValido(hash: unknown): hash is string {
  return typeof hash === 'string' && /^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(hash)
}
export async function criarHashSenha(senha: string) {
  if (senha.trim().length < 6 || senha.length > 200) throw new Error('Use uma senha de 6 a 200 caracteres.')
  const salt = randomBytes(16).toString('hex')
  return `scrypt$${salt}$${(await derivar(senha, salt)).toString('hex')}`
}
export async function conferirSenha(senha: unknown, hash: string) {
  if (typeof senha !== 'string' || senha.length > 200 || !hashValido(hash)) return false
  const [, salt, esperado] = hash.split('$')
  return timingSafeEqual(await derivar(senha, salt), Buffer.from(esperado, 'hex'))
}
