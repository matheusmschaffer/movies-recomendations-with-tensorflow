import { View } from './View.js';

export class ProductView extends View {
    #productList = document.querySelector('#productList');
    #buttons;
    #productTemplate;
    #onBuyProduct;

    #readyPromise;

    constructor() {
        super();
        this.#readyPromise = this.#loadResources();
    }

    async #loadResources() {
        this.#productTemplate = await this.loadTemplate('./src/view/templates/product-card.html');
    }

    // Aguarda o template estar pronto antes de renderizar
    ready() {
        return this.#readyPromise;
    }

    onUserSelected(user) {
        this.setButtonsState(user.id ? false : true);
    }

    registerBuyProductCallback(callback) {
        this.#onBuyProduct = callback;
    }

    render(movies, disableButtons = true) {
        if (!this.#productTemplate) return;

        const html = movies.map(movie => {
            return this.replaceTemplate(this.#productTemplate, {
                id: movie.id,
                name: movie.name,
                genres: Array.isArray(movie.genres) ? movie.genres.join(', ') : movie.genres,
                year: movie.year ?? 'N/A',
                // score de recomendação (0-1) quando vem do modelo
                imdbScore: movie.score ?? 'N/A',
                recommendationScore: movie.recommendationScore
                    ? `${(movie.recommendationScore * 100).toFixed(0)}`
                    : '',
                product: JSON.stringify(movie)
            });
        }).join('');

        this.#productList.innerHTML = html;
        this.attachBuyButtonListeners();
        this.setButtonsState(disableButtons);
    }

    setButtonsState(disabled) {
        if (!this.#buttons) {
            this.#buttons = document.querySelectorAll('.buy-now-btn');
        }
        this.#buttons.forEach(button => {
            button.disabled = disabled;
        });
    }

    attachBuyButtonListeners() {
        this.#buttons = document.querySelectorAll('.buy-now-btn');
        this.#buttons.forEach(button => {
            button.addEventListener('click', (event) => {
                const movie = JSON.parse(button.dataset.product);
                const originalText = button.innerHTML;
                button.innerHTML = '<i class="bi bi-check-circle-fill"></i> Added';
                button.classList.remove('btn-primary');
                button.classList.add('btn-success');
                setTimeout(() => {
                    button.innerHTML = originalText;
                    button.classList.remove('btn-success');
                    button.classList.add('btn-primary');
                }, 500);
                this.#onBuyProduct(movie, button);
            });
        });
    }
}