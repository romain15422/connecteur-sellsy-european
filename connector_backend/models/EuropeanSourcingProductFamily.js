import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

class EuropeanSourcingProductFamily extends Model {}

EuropeanSourcingProductFamily.init(
  {
    id: {
      type: DataTypes.BIGINT,
      primaryKey: true,
    },
    marquable: DataTypes.BOOLEAN,
    key: DataTypes.STRING,
    created_at: DataTypes.DATE,
    code_douanier: DataTypes.STRING,
    updated_at: DataTypes.DATE,
    last_indexed_at: DataTypes.DATE,
    country_of_origin: DataTypes.STRING,
    main_product_image_id: DataTypes.INTEGER,
    main_category_id: DataTypes.INTEGER,
    best_variant_id: DataTypes.INTEGER,
    main_variant_id: DataTypes.INTEGER,
    internal_reference: DataTypes.STRING,
    product_order: DataTypes.INTEGER,
  },
  {
    sequelize,
    modelName: 'ProductFamily',
    tableName: 'product_families',
    charset: 'utf8mb4',
    collate: 'utf8mb4_unicode_ci',
    timestamps: false,
  }
);

export default EuropeanSourcingProductFamily;
