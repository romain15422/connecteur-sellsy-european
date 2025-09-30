import {EuropeanSourcingSize} from '../models/EuropeanSourcingindex.js';

class SizeRepository {
  async findById(id, options = {}) {
    return await EuropeanSourcingSize.findByPk(id, options);
  }

  async createSize(data, options = {}) {
    return await EuropeanSourcingSize.create(data, options);
  }

  async updateSize(size, data, options = {}) {
    return await size.update(data, options);
  }
}

export default new SizeRepository();
