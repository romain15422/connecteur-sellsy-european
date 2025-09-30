import { Model, DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

class EuropeanSourcingCaracteristique extends Model {}

EuropeanSourcingCaracteristique.init(
  {
    id: {
      type: DataTypes.BIGINT,
      primaryKey: true,
    },
    type: DataTypes.STRING,
    value: DataTypes.STRING,
    slug: DataTypes.STRING,
    additionnal_text_data: DataTypes.STRING,
    name: DataTypes.STRING,
    multiple_type: DataTypes.STRING,
    parent_id: DataTypes.INTEGER,
    attr_position: DataTypes.INTEGER,
    full_hierarchy_value: DataTypes.TEXT,
    group: DataTypes.BOOLEAN,
    group_additionnal_text_data_type: DataTypes.STRING,
    group_name: DataTypes.STRING,
    group_id: DataTypes.STRING,
    group_slug: DataTypes.STRING,
  },
  {
    sequelize,
    modelName: 'Caracteristique',
    tableName: 'caracteristiques',
    charset: 'utf8mb4',
    collate: 'utf8mb4_unicode_ci',
    timestamps: false,
  }
);

export default EuropeanSourcingCaracteristique;

