import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

class EuropeanSourcingMarque extends Model {}

EuropeanSourcingMarque.init(
  {
    id: {
      type: DataTypes.BIGINT,
      primaryKey: true,
    },
    name: DataTypes.STRING,
    logo_id: DataTypes.BIGINT,
    suffix: DataTypes.STRING,
    slug: DataTypes.STRING,
  },
  {
    sequelize,
    modelName: 'Marque',
    tableName: 'marques',
    charset: 'utf8mb4',
    collate: 'utf8mb4_unicode_ci',
    timestamps: false,
  }
);

export default EuropeanSourcingMarque;

