import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

class EuropeanSourcingFournisseur extends Model {}

EuropeanSourcingFournisseur.init({
    id: {
        type: DataTypes.BIGINT,
        primaryKey: true,
    },
    vat_identification_number: {
        type: DataTypes.STRING,
        allowNull: true,
    },
    name: DataTypes.STRING,
    legal_name: DataTypes.STRING,
    slug: DataTypes.STRING,
}, 
{
    sequelize,
    modelName: 'Fournisseur',
    tableName: 'fournisseurs',
    charset: 'utf8mb4',
    collate: 'utf8mb4_unicode_ci',
    timestamps: false,
  }
);

export default EuropeanSourcingFournisseur;