import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

class EuropeanSourcingImage extends Model {}

EuropeanSourcingImage.init(
  {
    id: {
      type: DataTypes.BIGINT,
      primaryKey: true,
    },
    original_filename: DataTypes.STRING,
    url: DataTypes.STRING,
  },
  {
    sequelize,
    modelName: 'Image',
    tableName: 'images',
    charset: 'utf8mb4',
    collate: 'utf8mb4_unicode_ci',
    timestamps: false,
  }
);

export default EuropeanSourcingImage;

