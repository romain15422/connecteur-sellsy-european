import {EuropeanSourcingCategory}  from '../models/EuropeanSourcingindex.js';

class CategoryRepository {
  async findById(id, options = {}) {
    return await EuropeanSourcingCategory.findByPk(id, options);
  }

  async createCategory(data, options = {}) {
    return await EuropeanSourcingCategory.create(data, options);
  }

  async updateCategory(category, data, options = {}) {
    return await category.update(data, options);
  }

  async findAll(options = {}) {
    return await EuropeanSourcingCategory.findAll({
      attributes: ['id', 'name'],
      ...options,
    });
  }
}

export default new CategoryRepository();
