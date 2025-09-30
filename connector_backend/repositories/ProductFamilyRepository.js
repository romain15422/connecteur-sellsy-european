import {EuropeanSourcingProductFamily} from '../models/EuropeanSourcingindex.js';

class ProductFamilyRepository {
  async findById(id, options = {}) {
    return await EuropeanSourcingProductFamily.findByPk(id, options);
  }

  async createProductFamily(data, options = {}) {
    return await EuropeanSourcingProductFamily.create(data, options);
  }

  async updateProductFamily(productFamily, data, options = {}) {
    return await productFamily.update(data, options);
  }

  /**
   * Supprime un produit par son identifiant.
   * @param {string} ref
   * @param {object} options
   * @returns {Promise<boolean>}
   */
  async deleteByRefInterne(ref, options = {}) {
    const deletedCount = await EuropeanSourcingProductFamily.destroy({
      where: { internal_reference: ref },
      ...options,
    });
    return deletedCount > 0;
  }
}

export default new ProductFamilyRepository();
