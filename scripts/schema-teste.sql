-- Exclusivo do banco local criado por npm run teste:iniciar. Sem dados de produção.
CREATE TABLE IF NOT EXISTS cortes (
  numero INTEGER PRIMARY KEY,
  produto TEXT NOT NULL,
  mesa TEXT NOT NULL,
  itens_finalizados INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS producao (
  id BIGSERIAL PRIMARY KEY,
  numero_corte INTEGER NOT NULL REFERENCES cortes(numero),
  data DATE NOT NULL,
  turno TEXT NOT NULL,
  operador TEXT NOT NULL,
  folha_inicio INTEGER NOT NULL,
  folha_parou INTEGER NOT NULL,
  status TEXT NOT NULL,
  hora_inicio TEXT,
  hora_fim TEXT
);
CREATE TABLE IF NOT EXISTS itens_corte (
  id BIGSERIAL PRIMARY KEY,
  numero_corte INTEGER NOT NULL REFERENCES cortes(numero),
  modelo TEXT NOT NULL,
  cor TEXT NOT NULL,
  tecido TEXT NOT NULL,
  metragem_usada NUMERIC NOT NULL,
  sobra_metros NUMERIC NOT NULL DEFAULT 0,
  perda_metros NUMERIC NOT NULL DEFAULT 0,
  metros_faltantes NUMERIC NOT NULL DEFAULT 0,
  quantidade_pecas NUMERIC NOT NULL
);
