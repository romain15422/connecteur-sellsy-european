import {EuropeanSourcingMarque} from '../models/EuropeanSourcingindex.js';

class MarqueRepository {
  async findById(id, options = {}) {
    return await EuropeanSourcingMarque.findByPk(id, options);
  }

  async createMarque(data, options = {}) {
    return await EuropeanSourcingMarque.create(data, options);
  }

  async updateMarque(marque, data, options = {}) {
    return await marque.update(data, options);
  }
}

export default new MarqueRepository();