import {EuropeanSourcingProductQuantity} from '../models/EuropeanSourcingindex.js';

class ProductQuantityRepository {
  async findById(id, options = {}) {
    return await EuropeanSourcingProductQuantity.findByPk(id, options);
  }

  async createProductQuantity(data, options = {}) {
    return await EuropeanSourcingProductQuantity.create(data, options);
  }

  async updateProductQuantity(productQuantity, data, options = {}) {
    return await productQuantity.update(data, options);
  }
}

export default new ProductQuantityRepository();
