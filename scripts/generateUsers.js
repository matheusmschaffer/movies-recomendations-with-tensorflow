import pg from 'pg';

const { Pool } = pg;

const pool = new Pool({
    host: 'localhost',
    port: 5432,
    user: 'admin',
    password: 'admin',
    database: 'imdb',
});

// Nomes para deixar os usuários mais legíveis
const NAMES = [
    'Alice', 'Bruno', 'Carla', 'Diego', 'Elena',
    'Felipe', 'Gabriela', 'Henrique', 'Isabela', 'João',
    'Karen', 'Lucas', 'Mariana', 'Nicolas', 'Olivia',
    'Pedro', 'Quinn', 'Rafael', 'Sofia', 'Thiago',
    'Ursula', 'Victor', 'Wendy', 'Xavier', 'Yasmin',
    'Zeca', 'Amanda', 'Bernardo', 'Claudia', 'Danilo'
];

function randomBetween(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom(arr, n) {
    const shuffled = [...arr].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, n);
}

async function generateUsers() {
    const client = await pool.connect();

    try {
        // Busca todos os filmes do banco
        const { rows: movies } = await client.query(`
            SELECT id, name, genres, score, year
            FROM movies
            WHERE status = 'Released'
              AND score IS NOT NULL
              AND genres IS NOT NULL
            ORDER BY id
        `);

        // Extrai todos os gêneros únicos
        const allGenres = [...new Set(movies.flatMap(m => m.genres))];
        console.log(`Total de filmes: ${movies.length}`);
        console.log(`Gêneros disponíveis: ${allGenres.join(', ')}\n`);

        const numUsers = randomBetween(3, 20);
        const users = [];

        for (let i = 0; i < numUsers; i++) {
            const name = NAMES[i % NAMES.length];
            const age = randomBetween(18, 60);
            const id = i + 1;
            const minScorePreference = randomBetween(60, 80);
            const maxScorePreference = minScorePreference + randomBetween(10, 20);

            // Cada usuário tem 1-3 gêneros favoritos
            const favoriteGenres = pickRandom(allGenres, randomBetween(1, 3));

            // Filmes que batem com os gêneros favoritos
            const matchingMovies = movies.filter(m =>
                m.genres.some(g => favoriteGenres.includes(g)) &&
                m.score >= minScorePreference &&
                m.score <= maxScorePreference
            );

            // Filmes que não batem (para misturar um pouco)
            const otherMovies = movies.filter(m =>
                !m.genres.some(g => favoriteGenres.includes(g))
            );

            const numPurchases = randomBetween(100, 165);

            // 80% dos filmes assistidos são do gênero favorito, 20% aleatórios
            const numFavorite = Math.floor(numPurchases * 0.8);
            const numOther = numPurchases - numFavorite;

            const watchedFavorite = pickRandom(matchingMovies, Math.min(numFavorite, matchingMovies.length));
            const watchedOther = pickRandom(otherMovies, Math.min(numOther, otherMovies.length));
            const watched = [...watchedFavorite, ...watchedOther];

            users.push({
                id,
                name,
                age,
                favoriteGenres,
                purchases: watched.map(m => ({ name: m.name, genres: m.genres, score: m.score, year: m.year }))
            });
        }

        // Salva como JSON para o Worker consumir
        const output = JSON.stringify(users, null, 2);
        await import('fs').then(fs => fs.writeFileSync('./data/users.json', output));

        console.log(`✅ ${numUsers} usuários gerados e salvos em data/users.json`);
        console.log('\nExemplo de usuário gerado:');
        console.log(JSON.stringify(users[0], null, 2));

    } finally {
        client.release();
        await pool.end();
    }
}

generateUsers();