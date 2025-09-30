import {EuropeanSourcingPrice} from '../models/EuropeanSourcingindex.js';

class PriceRepository {
  async findById(id, options = {}) {
    return await EuropeanSourcingPrice.findByPk(id, options);
  }

  async createPrice(data, options = {}) {
    return await EuropeanSourcingPrice.create(data, options);
  }

  async updatePrice(price, data, options = {}) {
    return await price.update(data, options);
  }
}

export default new PriceRepository();

