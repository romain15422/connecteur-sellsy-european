import {EuropeanSourcingCaracteristique}  from '../models/EuropeanSourcingindex.js';

class CaracteristiqueRepository {
  async findById(id, options = {}) {
    return await EuropeanSourcingCaracteristique.findByPk(id, options);
  }

  async createCaracteristique(data, options = {}) {
    return await EuropeanSourcingCaracteristique.create(data, options);
  }

  async updateCaracteristique(caracteristique, data, options = {}) {
    return await caracteristique.update(data, options);
  }
}

export default new CaracteristiqueRepository();
