const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto')
const {spawn, execFileSync} = require('node:child_process')
const {Pool} = require('pg')
const raiz = path.resolve(__dirname, '..'), nome = 'controle-corte-teste-db'
const docker = args => execFileSync('docker', args, {encoding:'utf8',stdio:['ignore','pipe','pipe'],windowsHide:true})
async function main() {
  if (!fs.existsSync(path.join(raiz,'.auth.local.json')) && !process.env.AUTH_CREDENTIALS) throw new Error('Configure primeiro as senhas: npm run auth:setup')
  const arquivo = path.join(raiz,'.teste.local.json')
  let config
  if (fs.existsSync(arquivo)) config = JSON.parse(fs.readFileSync(arquivo,'utf8'))
  else {
    config = {senha:crypto.randomBytes(32).toString('hex'),porta:5434}
    fs.writeFileSync(arquivo,JSON.stringify(config),{flag:'wx',mode:0o600})
  }
  if (!/^[a-f0-9]{64}$/.test(config.senha) || config.porta !== 5434) throw new Error('Configuração local de teste inválida.')
  let container
  try {container = JSON.parse(docker(['inspect',nome]))[0]} catch {}
  if (container) {
    if (container.Config?.Labels?.['controle-corte.ambiente'] !== 'teste') throw new Error('Já existe um container com esse nome que não pertence ao ambiente de testes.')
    const portas = container.HostConfig?.PortBindings?.['5432/tcp']
    if (!portas?.some(p=>p.HostIp==='127.0.0.1' && p.HostPort==='5434')) throw new Error('As portas do container de teste não correspondem à configuração local.')
    if (!container.State.Running) docker(['start',nome])
  } else {
    execFileSync('docker',['run','--detach','--name',nome,'--label','controle-corte.ambiente=teste',
      '--publish','127.0.0.1:5434:5432','--env','POSTGRES_PASSWORD','--env','POSTGRES_USER=controle_teste',
      '--env','POSTGRES_DB=controle_corte_teste','--mount','type=volume,source=controle-corte-teste-dados,target=/var/lib/postgresql/data','postgres:17'],
      {env:{...process.env,POSTGRES_PASSWORD:config.senha},stdio:['ignore','ignore','pipe'],windowsHide:true})
  }
  const conexao=`postgresql://controle_teste:${config.senha}@127.0.0.1:5434/controle_corte_teste`
  const pool=new Pool({connectionString:conexao,ssl:false,connectionTimeoutMillis:1000})
  try {
    for(let i=0;;i++) {
      try{await pool.query('SELECT 1');break}catch{if(i>=40)throw new Error('O PostgreSQL de testes não ficou disponível. Confira o Docker Desktop.');await new Promise(r=>setTimeout(r,500))}
    }
    await pool.query(fs.readFileSync(path.join(__dirname,'schema-teste.sql'),'utf8'))
  } finally {await pool.end()}
  console.log('Ambiente de TESTES: http://localhost:3002 — entre com teste ou admin. Banco separado, sem importar dados reais.')
  const filho=spawn(process.execPath,['dist/server.js'],{cwd:raiz,stdio:'inherit',windowsHide:true,
    env:{...process.env,APP_ENV:'teste',TEST_DATABASE_URL:conexao,PORT:'3002'}})
  filho.on('error',()=>{console.error('Não foi possível iniciar o servidor de testes.');process.exitCode=1})
  filho.on('exit',codigo=>{process.exitCode=codigo??1})
}
main().catch(e=>{console.error(e.code==='ENOENT'?'Abra o Docker Desktop para iniciar o ambiente de testes.':e.message);process.exitCode=1})
