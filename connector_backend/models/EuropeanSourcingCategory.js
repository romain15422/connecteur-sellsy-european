import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

class EuropeanSourcingCategory extends Model {}

EuropeanSourcingCategory.init(
  {
    id: {
      type: DataTypes.BIGINT,
      primaryKey: true,
    },
    parent_id: DataTypes.INTEGER,
    full_hierarchy_name: DataTypes.STRING,
    name: DataTypes.STRING,
    slug: DataTypes.STRING,
  },
  {
    sequelize,
    modelName: 'Category',
    tableName: 'categories',
    charset: 'utf8mb4',
    collate: 'utf8mb4_unicode_ci',
    timestamps: false,
  }
);

export default EuropeanSourcingCategory;

