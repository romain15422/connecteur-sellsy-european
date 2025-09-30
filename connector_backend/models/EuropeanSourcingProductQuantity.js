import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

class EuropeanSourcingProductQuantity extends Model {}

EuropeanSourcingProductQuantity.init(
  {
    id: {
      type: DataTypes.STRING,
      primaryKey: true,
    },
    value: DataTypes.INTEGER,
  },
  {
    sequelize,
    modelName: 'ProductQuantity',
    tableName: 'product_quantities',
    charset: 'utf8mb4',
    collate: 'utf8mb4_unicode_ci',
    timestamps: false,
  }
);

export default EuropeanSourcingProductQuantity;
