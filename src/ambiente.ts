import 'dotenv/config'

export function configurarAmbiente(env: NodeJS.ProcessEnv = process.env) {
  const ambiente = env.APP_ENV || 'producao'
  if (!['producao', 'teste'].includes(ambiente)) throw new Error('APP_ENV deve ser producao ou teste.')
  const conexao = ambiente === 'teste' ? env.TEST_DATABASE_URL : env.DATABASE_URL
  if (!conexao) throw new Error(ambiente === 'teste' ? 'Configure TEST_DATABASE_URL para um banco separado.' : 'DATABASE_URL não configurada.')
  const identidade = (valor: string) => {
    const u = new URL(valor)
    if (!['postgres:', 'postgresql:'].includes(u.protocol)) throw new Error('URL PostgreSQL inválida.')
    return `${u.hostname.toLowerCase()}:${u.port || '5432'}${decodeURIComponent(u.pathname)}`
  }
  if (ambiente === 'teste' && env.DATABASE_URL && identidade(conexao) === identidade(env.DATABASE_URL)) {
    throw new Error('O banco de testes deve ser diferente do banco de produção.')
  }
  const url = new URL(conexao)
  return {ambiente: ambiente as 'producao' | 'teste', conexao,
    ssl: ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ? false as const : {rejectUnauthorized: false}}
}
