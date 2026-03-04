export class ProductService {
    async getProducts() {
        const response = await fetch('http://localhost:3001/api/movies');
        return await response.json();
    }

    async getProductById(id) {
        const movies = await this.getProducts();
        return movies.find(movie => movie.id === id);
    }

    async getProductsByIds(ids) {
        const movies = await this.getProducts();
        return movies.filter(movie => ids.includes(movie.id));
    }
}