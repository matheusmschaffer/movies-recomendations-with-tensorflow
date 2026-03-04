export class GenreStatsView {
    #container = document.querySelector('#genresByAgeContainer');

    // cores fixas para os gêneros
    #colors = [
        'primary', 'secondary', 'success', 'danger', 
        'warning', 'info', 'dark'
    ];

    render(genreCountByAgeGroup) {
        const html = Object.entries(genreCountByAgeGroup)
            .sort(([a], [b]) => a - b) // ordena por faixa etária
            .map(([ageGroup, genres]) => {
                // ordena gêneros por contagem e pega top 5
                const topGenres = Object.entries(genres)
                    .sort(([, a], [, b]) => b - a)
                    .slice(0, 5);

                const badges = topGenres.map(([genre, count], i) => {
                    const color = this.#colors[i % this.#colors.length];
                    return `<span class="badge bg-${color} me-1 mb-1">${genre} (${count})</span>`;
                }).join('');

                return `
                    <div class="mb-3">
                        <strong>${ageGroup}s</strong>
                        <div class="mt-1">${badges}</div>
                    </div>
                `;
            }).join('');

        this.#container.innerHTML = html;
    }
}