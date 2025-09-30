import {EuropeanSourcingImage} from '../models/EuropeanSourcingindex.js';

class ImageRepository {
  async findById(id, options = {}) {
    return await EuropeanSourcingImage.findByPk(id, options);
  }

  async createImage(data, options = {}) {
    return await EuropeanSourcingImage.create(data, options);
  }

  async updateImage(image, data, options = {}) {
    return await image.update(data, options);
  }
}

export default new ImageRepository();
