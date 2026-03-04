import "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js";
import { workerEvents } from "../events/constants.js";

let _globalCtx = {};
let _model = {};

const WEIGHTS = {
  genre: 0.5, // gênero é o principal indicador de gosto
  score: 0.3, // qualidade do filme
  year: 0.1, // preferência por época
  age: 0.1, // faixa etária do usuário
};

const normalize = (value, min, max) => (value - min) / (max - min || 1);

function makeContext(movies, users) {
  const ages = users.map((u) => u.age);
  const scores = movies.map((m) => m.score ?? 0);
  const years = movies.map((m) => m.year ?? 2000);

  const minAge = Math.min(...ages);
  const maxAge = Math.max(...ages);
  const minScore = Math.min(...scores);
  const maxScore = Math.max(...scores);
  const minYear = Math.min(...years);
  const maxYear = Math.max(...years);

  const globalGenreCount = {}
  const genreCountByAgeGroup = {}

  users.forEach(user => {
      const ageGroup = Math.floor(user.age / 10) * 10 // 18→10, 25→20, 35→30
      user.purchases.forEach(movie => {
          movie.genres.forEach(genre => {
              globalGenreCount[genre] = (globalGenreCount[genre] || 0) + 1
              if (!genreCountByAgeGroup[ageGroup]) genreCountByAgeGroup[ageGroup] = {}
              genreCountByAgeGroup[ageGroup][genre] = (genreCountByAgeGroup[ageGroup][genre] || 0) + 1
          })
      })
  })

  // Extrai todos os gêneros únicos de todos os filmes
  // genres no banco é um array: ["Action", "Drama"]
  const genres = [...new Set(movies.flatMap((m) => m.genres ?? []))];

  const genresIndex = Object.fromEntries(
    genres.map((genre, index) => [genre, index]),
  );

  // Média de idade dos usuários que assistiram cada filme
  const midAge = (minAge + maxAge) / 2;
  const ageSums = {};
  const ageCounts = {};

  users.forEach((user) => {
    user.purchases.forEach((m) => {
      ageSums[m.name] = (ageSums[m.name] || 0) + user.age;
      ageCounts[m.name] = (ageCounts[m.name] || 0) + 1;
    });
  });

  const movieAvgAgeNorm = Object.fromEntries(
    movies.map((movie) => {
      const avg = ageCounts[movie.name]
        ? ageSums[movie.name] / ageCounts[movie.name]
        : midAge;
      return [movie.name, normalize(avg, minAge, maxAge)];
    }),
  );

  return {
    movies,
    users,
    genresIndex,
    movieAvgAgeNorm,
    minAge,
    maxAge,
    globalGenreCount,       // ← adiciona
    genreCountByAgeGroup,
    minScore,
    maxScore,
    minYear,
    maxYear,
    numGenres: genres.length,
    // score + year + age + genres
    dimentions: 3 + genres.length,
  };
  
}

//const oneHotWeighted = (index, length, weight) =>
//  tf.oneHot(index, length).cast("float32").mul(weight);

// Transforma um array de gêneros em um vetor multi-hot ponderado
// Ex: ["Action", "Drama"] com 5 gêneros → [0.5, 0, 0.5, 0, 0]
function encodeGenres(movieGenres, context) {
  const genres = Array.isArray(movieGenres) 
    ? movieGenres 
    : (movieGenres ?? '').split(',').map(g => g.trim());
  
  const vector = new Float32Array(context.numGenres);
  genres.forEach((genre) => {  // ← usa genres, não movieGenres
    const index = context.genresIndex[genre];
    if (index !== undefined) {
      vector[index] = WEIGHTS.genre;
    }
  });
  return tf.tensor1d(vector);
}

function encodeMovie(movie, context) {
  // Score normalizado com peso
  const score = tf.tensor1d([
    normalize(movie.score ?? 0, context.minScore, context.maxScore) *
      WEIGHTS.score,
  ]);

  // Ano de lançamento normalizado com peso
  const year = tf.tensor1d([
    normalize(movie.year ?? context.minYear, context.minYear, context.maxYear) *
      WEIGHTS.year,
  ]);

  // Idade média de quem assistiu, normalizada com peso
  const age = tf.tensor1d([
    (context.movieAvgAgeNorm[movie.name] ?? 0.5) * WEIGHTS.age,
  ]);

  // Gêneros como multi-hot (um filme pode ter vários)
  const genres = encodeGenres(movie.genres ?? [], context);

  return tf.concat1d([score, year, age, genres]);
}

function encodeUser(user, context) {
  if (user.purchases.length) {
    return tf
      .stack(user.purchases.map((movie) => encodeMovie(movie, context)))
      .mean(0)
      .reshape([1, context.dimentions]);
  }

  const ageGroup = Math.floor(user.age / 10) * 10
const genreCounts = context.genreCountByAgeGroup[ageGroup] 
    ?? context.globalGenreCount

// normaliza os counts para 0-1 e aplica o peso
const maxCount = Math.max(...Object.values(genreCounts))
const vector = new Float32Array(context.numGenres)
Object.entries(genreCounts).forEach(([genre, count]) => {
    const index = context.genresIndex[genre]
    if (index !== undefined) {
        vector[index] = (count / maxCount) * WEIGHTS.genre
    }
})

  // Fallback para usuário sem histórico
  return tf
    .concat1d([
      tf.zeros([1]), // score
      tf.zeros([1]), // year
      tf.tensor1d([
        normalize(user.age, context.minAge, context.maxAge) * WEIGHTS.age,
      ]),
      tf.tensor1d(vector),
    ])
    .reshape([1, context.dimentions]);
}

function createTrainingData(context) {
  const positives = []; // label 1 — usuário assistiu
  const negatives = []; // label 0 — usuário não assistiu

  context.users
    .filter((u) => u.purchases.length)
    .forEach((user) => {
      const userVector = encodeUser(user, context).dataSync();
      context.movies.forEach((movie) => {
        const movieVector = encodeMovie(movie, context).dataSync();
        const entry = [...userVector, ...movieVector];
        const watched = user.purchases.some((p) => p.name === movie.name);

        if (watched) {
          positives.push(entry);
        } else {
          negatives.push(entry);
        }
      });
    });

  // Balanceia: usa o mesmo número de positivos e negativos
  // Sem isso o modelo aprende a responder sempre 0 (98% não assistiu)
  const size = positives.length;
  const shuffledNegatives = negatives.sort(() => Math.random() - 0.5).slice(0, size * 3); // pega um pouco mais de negativos para dar variedade

  const input = [...positives, ...shuffledNegatives];
  const labels = [
    ...new Array(size).fill(1),
    ...new Array(shuffledNegatives.length).fill(0),
  ];

  // Embaralha o dataset final para não treinar primeiro todos os 1s depois todos os 0s
  const indices = input.map((_, i) => i).sort(() => Math.random() - 0.5);
  const shuffledInput = indices.map((i) => input[i]);
  const shuffledLabels = indices.map((i) => labels[i]);

  console.log(`Training data: ${size} positivos + ${shuffledNegatives.length} negativos = ${input.length} total`);

  return {
    xs: tf.tensor2d(shuffledInput),
    ys: tf.tensor2d(shuffledLabels, [shuffledLabels.length, 1]),
    inputDimention: context.dimentions * 2,
  };
}

async function configureNeuralNetAndTrain(trainData) {
  const model = tf.sequential();
  model.add(
    tf.layers.dense({
      inputShape: [trainData.inputDimention],
      units: 64,
      activation: "relu",
    }),
  );
  model.add(tf.layers.dropout({ rate: 0.3 }));
  model.add(tf.layers.dense({ units: 32, activation: "relu" }));
  model.add(tf.layers.dropout({ rate: 0.2 }));
  model.add(tf.layers.dense({ units: 1, activation: "sigmoid" }));

  model.compile({
    optimizer: tf.train.adam(0.001),
    loss: "binaryCrossentropy",
    metrics: ["accuracy"],
  });

  await model.fit(trainData.xs, trainData.ys, {
    epochs: 100,
    batchSize: 128,
    shuffle: true,
    callbacks: {
      onEpochEnd: (epoch, logs) => {
        postMessage({
          type: workerEvents.trainingLog,
          epoch,
          loss: logs.loss,
          accuracy: logs.acc,
        });
      },
    },
  });

  return model;
}

async function trainModel({ users }) {
  try {
    postMessage({
      type: workerEvents.progressUpdate,
      progress: { progress: 1 },
    });

    // Busca filmes da API Express (que lê do Postgres)
    const movies = await (
      await fetch("http://localhost:3001/api/movies")
    ).json();
    console.log(`Filmes carregados: ${movies.length}`);
    const context = makeContext(movies, users);
    

    // Pré-computa os vetores de todos os filmes para usar na recomendação
    context.productVectors = movies.map((movie) => ({
      name: movie.name,
      meta: { ...movie },
      vector: encodeMovie(movie, context).dataSync(),
    }));

    _globalCtx = context;

    const trainData = createTrainingData(context);
    
    _model = await configureNeuralNetAndTrain(trainData);

    postMessage({
      type: workerEvents.progressUpdate,
      progress: { progress: 100 },
    });
    postMessage({ type: workerEvents.trainingComplete });

    postMessage({ 
    type: workerEvents.genreStatsByAge,
    data: _globalCtx.genreCountByAgeGroup
    });
    
  } catch (err) {
    console.error("Erro no trainModel:", err);
  }
}

function recommend({ user }) {
  if (!_model) return;
  const context = _globalCtx;

  const userVector = encodeUser(user, context).dataSync();
  const inputs = context.productVectors.map(({ vector }) => [
    ...userVector,
    ...vector,
  ]);
  const inputTensor = tf.tensor2d(inputs);
  const predictions = _model.predict(inputTensor);
  const scores = predictions.dataSync();

  const recommendations = context.productVectors.map((item, index) => ({
    ...item.meta,
    name: item.name,
    recommendationScore: scores[index],
  }));

  const sortedItems = recommendations.sort((a, b) => b.recommendationScore - a.recommendationScore);

  postMessage({
    type: workerEvents.recommend,
    user,
    recommendations: sortedItems,
  });
}

const handlers = {
  [workerEvents.trainModel]: trainModel,
  [workerEvents.recommend]: recommend,
};

self.onmessage = (e) => {
  const { action, ...data } = e.data;
  if (handlers[action]) handlers[action](data);
};
