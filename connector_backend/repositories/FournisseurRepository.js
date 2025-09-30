import {EuropeanSourcingFournisseur}  from '../models/EuropeanSourcingindex.js';

class FournisseurRepository {
    async findById(id, options = {}) {
      return await EuropeanSourcingFournisseur.findByPk(id, options);
    }
  
    async createFournisseur(data, options = {}) {
      return await EuropeanSourcingFournisseur.create(data, options);
    }
  
    async updateFournisseur(fournisseur, data, options = {}) {
      return await fournisseur.update(data, options);
    }
  }
  
  export default new FournisseurRepository();