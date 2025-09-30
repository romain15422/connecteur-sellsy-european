import {EuropeanSourcingFournisseurProfile} from '../models/EuropeanSourcingindex.js';

class FournisseurProfileRepository {
  async findById(id, options = {}) {
    return await EuropeanSourcingFournisseurProfile.findByPk(id, options);
  }

  async createFournisseurProfile(data, options = {}) {
    return await EuropeanSourcingFournisseurProfile.create(data, options);
  }

  async updateFournisseurProfile(fournisseurProfile, data, options = {}) {
    return await fournisseurProfile.update(data, options);
  }
}

export default new FournisseurProfileRepository();
