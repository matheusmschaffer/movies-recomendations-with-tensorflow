import express from 'express';
import pg from 'pg';

const { Pool } = pg;
const app = express();

// Permite requisições do browser-sync na porta 3000
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', 'http://localhost:3000');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    next();
});

const pool = new Pool({
    host: 'localhost',
    port: 5432,
    user: 'admin',
    password: 'admin',
    database: 'imdb',
});

// Retorna todos os filmes (usado pelo makeContext no Worker)
app.get('/api/movies', async (req, res) => {
    try {
        const { rows } = await pool.query(`
            SELECT id, name, year, score, genres, language, country, budget, revenue
            FROM movies
            WHERE status = 'Released'
              AND score IS NOT NULL
              AND genres IS NOT NULL
            ORDER BY score DESC
            LIMIT 5000
        `);
        res.json(rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: err.message });
    }
});

const PORT = 3001;
app.listen(PORT, () => {
    console.log(`API rodando em http://localhost:${PORT}`);
});