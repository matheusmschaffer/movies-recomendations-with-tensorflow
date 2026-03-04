export class GenreStatsController {
    #genreStatsView;
    #events;

    constructor({ genreStatsView, events }) {
        this.#genreStatsView = genreStatsView;
        this.#events = events;
        this.init();
    }

    static init(deps) {
        return new GenreStatsController(deps);
    }

    init() {
        this.#events.onGenreStatsByAge((data) => {
            this.#genreStatsView.render(data);
        });
    }
}