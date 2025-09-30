import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

class EuropeanSourcingProduct extends Model {}

EuropeanSourcingProduct.init(
  {
    id: {
      type: DataTypes.BIGINT,
      primaryKey: true,
    },
    reference_fournisseur: DataTypes.STRING,
    last_price_update: DataTypes.DATE,
    last_image_update: DataTypes.DATE,
    has_empreinte_carbone: DataTypes.BOOLEAN,
    description: DataTypes.TEXT,
    is_main_variant: DataTypes.BOOLEAN,
    marking_additional_information: DataTypes.STRING,
    poids_net: DataTypes.INTEGER,
    poids_brut: DataTypes.INTEGER,
    main_variant_image_id: DataTypes.INTEGER,
    dpp_id: DataTypes.INTEGER,
    stock: DataTypes.INTEGER,
    raw_description: DataTypes.TEXT,
    internal_reference: DataTypes.STRING,
    name: DataTypes.STRING,
    mandatory_marking: DataTypes.BOOLEAN,
    reference_interne: {
      type: DataTypes.STRING,
      unique: true,
    },
    delivery_times_value: DataTypes.INTEGER,
    packaging_id: DataTypes.INTEGER,
  },
  {
    sequelize,
    modelName: 'Product',
    tableName: 'products',
    charset: 'utf8mb4',
    collate: 'utf8mb4_unicode_ci',
    timestamps: false, 
  }
);

export default EuropeanSourcingProduct;


