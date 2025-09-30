import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

class EuropeanSourcingFournisseurProfile extends Model {}

EuropeanSourcingFournisseurProfile.init(
  {
    id: {
      type: DataTypes.BIGINT,
      primaryKey: true,
    },
    country_code: DataTypes.STRING,
    address_line1: DataTypes.STRING,
    address_line2: DataTypes.STRING,
    locality: DataTypes.STRING,
    postal_code: DataTypes.STRING,
    name: DataTypes.STRING,
  },
  {
    sequelize,
    modelName: 'FournisseurProfile',
    tableName: 'fournisseur_profiles',
    charset: 'utf8mb4',
    collate: 'utf8mb4_unicode_ci',
    timestamps: false,
  }
);

export default EuropeanSourcingFournisseurProfile;
