import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse';
import pg from 'pg';

const { Pool } = pg;

const pool = new Pool({
    host: 'localhost',
    port: 5432,
    user: 'admin',
    password: 'admin',
    database: 'imdb',
});

const CSV_PATH = path.resolve('./imdb_movies.csv');

// Extrai o ano de strings como "03/02/2023"
function parseYear(dateStr) {
    if (!dateStr) return null;
    const parts = dateStr.trim().split('/');
    // formato MM/DD/YYYY
    return parts.length === 3 ? parseInt(parts[2]) : null;
}

// Transforma "Drama, Action" em ["Drama", "Action"]
function parseGenres(genreStr) {
    if (!genreStr) return [];
    return genreStr.split(',').map(g => g.trim()).filter(Boolean);
}

async function importCsv() {
    const client = await pool.connect();

    try {
        console.log('Conectando ao banco...');
        await client.query('BEGIN');

        // Limpa a tabela antes de reimportar
        await client.query('TRUNCATE movies RESTART IDENTITY');

        const parser = fs.createReadStream(CSV_PATH).pipe(
            parse({
                columns: true,       // usa a primeira linha como header
                skip_empty_lines: true,
                trim: true,
            })
        );

        let count = 0;
        const batchSize = 500;
        let batch = [];

        for await (const row of parser) {
            batch.push({
                name: row.names,
                year: parseYear(row.date_x),
                score: parseFloat(row.score) || null,
                genres: parseGenres(row.genre),
                language: row.orig_lang || null,
                country: row.country || null,
                budget: parseFloat(row.budget_x) || null,
                revenue: parseFloat(row.revenue) || null,
                status: row.status || null,
                overview: row.overview || null,
            });

            // Insere em lotes para não sobrecarregar
            if (batch.length >= batchSize) {
                await insertBatch(client, batch);
                count += batch.length;
                console.log(`Inseridos: ${count} filmes...`);
                batch = [];
            }
        }

        // Insere o restante
        if (batch.length > 0) {
            await insertBatch(client, batch);
            count += batch.length;
        }

        await client.query('COMMIT');
        console.log(`✅ Importação concluída: ${count} filmes inseridos.`);

    } catch (err) {
        await client.query('ROLLBACK');
        console.error('❌ Erro na importação:', err.message);
        throw err;
    } finally {
        client.release();
        await pool.end();
    }
}

async function insertBatch(client, batch) {
    // Monta um INSERT com múltiplos valores de uma vez
    const values = [];
    const placeholders = batch.map((row, i) => {
        const base = i * 10;
        values.push(
            row.name,
            row.year,
            row.score,
            row.genres,
            row.language,
            row.country,
            row.budget,
            row.revenue,
            row.status,
            row.overview,
        );
        return `($${base+1}, $${base+2}, $${base+3}, $${base+4}, $${base+5}, $${base+6}, $${base+7}, $${base+8}, $${base+9}, $${base+10})`;
    });

    await client.query(
        `INSERT INTO movies (name, year, score, genres, language, country, budget, revenue, status, overview)
         VALUES ${placeholders.join(', ')}`,
        values
    );
}

importCsv();