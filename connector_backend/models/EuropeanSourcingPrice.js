import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

class EuropeanSourcingPrice extends Model {}

EuropeanSourcingPrice.init(
  {
    id: {
      type: DataTypes.BIGINT,
      primaryKey: true,
    },
    calculation_value: DataTypes.FLOAT,
    max_quantity: DataTypes.INTEGER,
    min_quantity: DataTypes.INTEGER,
    reduced_value: DataTypes.FLOAT,
    value: DataTypes.FLOAT,
  },
  {
    sequelize,
    modelName: 'Price',
    tableName: 'prices',
    charset: 'utf8mb4',
    collate: 'utf8mb4_unicode_ci',
    timestamps: false,
  }
);

export default EuropeanSourcingPrice;

