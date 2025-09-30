import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

class EuropeanSourcingPackaging extends Model {}

EuropeanSourcingPackaging.init(
  {
    id: {
      type: DataTypes.BIGINT,
      primaryKey: true,
    },
    inner_quantity: DataTypes.INTEGER,
    parent_id: DataTypes.INTEGER,
    poids: DataTypes.INTEGER,
    type: DataTypes.STRING,
  },
  {
    sequelize,
    modelName: 'Packaging',
    tableName: 'packagings',
    charset: 'utf8mb4',
    collate: 'utf8mb4_unicode_ci',
    timestamps: false,
  }
);

export default EuropeanSourcingPackaging;

