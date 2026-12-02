import "dotenv/config"
import { Pool } from "pg"
import { configurarAmbiente } from './ambiente'

const configuracao = configurarAmbiente()

const dbPg = new Pool({
  connectionString: configuracao.conexao,
  ssl: configuracao.ssl
})

dbPg.on("connect", () => {
  console.log("✅ Conectado ao Supabase PostgreSQL")
})

dbPg.on("error", (erro) => {
  console.error("❌ Erro inesperado no PostgreSQL:", erro)
})

export default dbPg
