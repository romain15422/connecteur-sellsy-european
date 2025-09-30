import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

class EuropeanSourcingSize extends Model {}

EuropeanSourcingSize.init(
  {
    id: {
      type: DataTypes.BIGINT,
      primaryKey: true,
    },
    type: DataTypes.STRING,
    value: DataTypes.FLOAT,
  },
  {
    sequelize,
    modelName: 'Size',
    tableName: 'sizes',
    charset: 'utf8mb4',
    collate: 'utf8mb4_unicode_ci',
    timestamps: false,
  }
);

export default EuropeanSourcingSize;

