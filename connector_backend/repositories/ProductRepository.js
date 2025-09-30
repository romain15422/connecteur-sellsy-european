import {EuropeanSourcingProduct} from '../models/EuropeanSourcingindex.js';

class ProductRepository {
  /**
   * Trouve un produit par son identifiant.
   * @param {number} id
   * @param {object} options
   * @returns {Promise<Product|null>}
   */
  async findById(id, options = {}) {
    return await EuropeanSourcingProduct.findByPk(id, options);
  }

  /**
   * Crée un nouveau produit.
   * @param {object} data 
   * @param {object} options
   * @returns {Promise<Product>}
   */
  async createProduct(data, options = {}) {
    return await EuropeanSourcingProduct.create(data, options);
  }

  /**
   * Met à jour un produit existant.
   * @param {Product} product
   * @param {object} data
   * @param {object} options
   * @returns {Promise<Product>}
   */
  async updateProduct(product, data, options = {}) {
    return await product.update(data, options);
  }
}

export default new ProductRepository();


