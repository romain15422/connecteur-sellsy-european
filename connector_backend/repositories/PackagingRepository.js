import {EuropeanSourcingPackaging} from '../models/EuropeanSourcingindex.js';

class PackagingRepository {
  async findById(id, options = {}) {
    return await EuropeanSourcingPackaging.findByPk(id, options);
  }

  async createPackaging(data, options = {}) {
    return await EuropeanSourcingPackaging.create(data, options);
  }

  async updatePackaging(packaging, data, options = {}) {
    return await packaging.update(data, options);
  }
}

export default new PackagingRepository();
