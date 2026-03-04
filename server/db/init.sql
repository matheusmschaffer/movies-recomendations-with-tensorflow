-- Habilita a extensão de vetores
CREATE EXTENSION IF NOT EXISTS vector;

-- Tabela principal de filmes
CREATE TABLE IF NOT EXISTS movies (
    id          SERIAL PRIMARY KEY,
    name        TEXT NOT NULL,
    year        INTEGER,
    score       FLOAT,
    genres      TEXT[],         -- array: ["Drama", "Action"]
    language    TEXT,
    country     TEXT,
    budget      FLOAT,
    revenue     FLOAT,
    status      TEXT,
    overview    TEXT
);

-- Índice para busca por similaridade vetorial (adicionado depois do import)
-- CREATE INDEX ON movies USING ivfflat (embedding vector_cosine_ops);