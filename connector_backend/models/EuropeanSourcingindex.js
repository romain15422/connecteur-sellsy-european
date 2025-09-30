import sequelize from '../config/database.js';
import EuropeanSourcingCaracteristique from './EuropeanSourcingCaracteristique.js';
import EuropeanSourcingCategory from './EuropeanSourcingCategory.js';
import EuropeanSourcingFournisseur from './EuropeanSourcingFournisseur.js';
import EuropeanSourcingFournisseurProfile from './EuropeanSourcingFournisseurProfile.js';
import EuropeanSourcingImage from './EuropeanSourcingImage.js';
import EuropeanSourcingMarque from './EuropeanSourcingMarque.js';
import EuropeanSourcingPackaging from './EuropeanSourcingPackaging.js';
import EuropeanSourcingPrice from './EuropeanSourcingPrice.js';
import EuropeanSourcingProduct from './EuropeanSourcingProduct.js';
import EuropeanSourcingProductFamily from './EuropeanSourcingProductFamily.js';
import EuropeanSourcingProductQuantity from './EuropeanSourcingProductQuantity.js';
import EuropeanSourcingSize from './EuropeanSourcingSize.js';

/* 
 * 1. Product <--> Caracteristique (belongsToMany)
 *    => onDelete: 'CASCADE' va supprimer les lignes dans la table de liaison
 *       si on supprime le product OU la caractéristique.
 */
EuropeanSourcingCaracteristique.belongsToMany(EuropeanSourcingProduct, {
  through: 'product_caracteristiques',
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});
EuropeanSourcingProduct.belongsToMany(EuropeanSourcingCaracteristique, {
  through: 'product_caracteristiques',
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});

/* 
 * 2. Category <--> ProductFamily (belongsToMany)
 */
EuropeanSourcingCategory.belongsToMany(EuropeanSourcingProductFamily, {
  through: 'product_family_categories',
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});
EuropeanSourcingProductFamily.belongsToMany(EuropeanSourcingCategory, {
  through: 'product_family_categories',
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});

/* 
 * 3. Fournisseur -> ProductFamily (hasMany / belongsTo)
 */
EuropeanSourcingFournisseur.hasMany(EuropeanSourcingProductFamily, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});
EuropeanSourcingProductFamily.belongsTo(EuropeanSourcingFournisseur, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});

/* 
 * 4. Fournisseur -> FournisseurProfile (hasMany / belongsTo)
 */
EuropeanSourcingFournisseur.hasMany(EuropeanSourcingFournisseurProfile, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});
EuropeanSourcingFournisseurProfile.belongsTo(EuropeanSourcingFournisseur, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});

/* 
 * 5. Image -> Product (belongsTo / hasMany)
 *    => Si on supprime un product, on veut supprimer ses images.
 */
EuropeanSourcingImage.belongsTo(EuropeanSourcingProduct, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});
EuropeanSourcingProduct.hasMany(EuropeanSourcingImage, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});

/* 
 * 6. Image -> Marque (hasOne / belongsTo)
 */
EuropeanSourcingImage.hasOne(EuropeanSourcingMarque, {
  foreignKey: 'logo_id',
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});
EuropeanSourcingMarque.belongsTo(EuropeanSourcingImage, {
  foreignKey: 'logo_id',
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});

/* 
 * 7. Marque -> ProductFamily (hasMany / belongsTo)
 */
EuropeanSourcingMarque.hasMany(EuropeanSourcingProductFamily, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});
EuropeanSourcingProductFamily.belongsTo(EuropeanSourcingMarque, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});

/* 
 * 8. Product <--> Packaging (Product hasOne, Packaging belongsTo)
 *    => Si on supprime le product, on supprime son packaging.
 */
EuropeanSourcingPackaging.belongsTo(EuropeanSourcingProduct, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});
EuropeanSourcingProduct.hasOne(EuropeanSourcingPackaging, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});

/* 
 * 9. Product <--> Price (Product hasMany, Price belongsTo)
 *    => Si on supprime le product, on supprime ses prices.
 */
EuropeanSourcingPrice.belongsTo(EuropeanSourcingProduct, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});
EuropeanSourcingProduct.hasMany(EuropeanSourcingPrice, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});

/* 
 * 10. ProductFamily <--> Product (Product belongsTo, ProductFamily hasMany)
 *     => Si on supprime la productFamily, on supprime les products associés.
 */
EuropeanSourcingProduct.belongsTo(EuropeanSourcingProductFamily, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});
EuropeanSourcingProductFamily.hasMany(EuropeanSourcingProduct, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});

/* 
 * 11. Product <--> ProductQuantity (Product hasMany, ProductQuantity belongsTo)
 *     => Si on supprime le product, on supprime ses productQuantities.
 */
EuropeanSourcingProductQuantity.belongsTo(EuropeanSourcingProduct, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});
EuropeanSourcingProduct.hasMany(EuropeanSourcingProductQuantity, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});

/* 
 * 12. FournisseurProfile <--> ProductQuantity (FournisseurProfile hasMany, ProductQuantity belongsTo)
 */
EuropeanSourcingProductQuantity.belongsTo(EuropeanSourcingFournisseurProfile, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});
EuropeanSourcingFournisseurProfile.hasMany(EuropeanSourcingProductQuantity, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});

/* 
 * 13. Product <--> Size (Product hasMany, Size belongsTo)
 *     => Si on supprime le product, on supprime les sizes associées.
 */
EuropeanSourcingSize.belongsTo(EuropeanSourcingProduct, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});
EuropeanSourcingProduct.hasMany(EuropeanSourcingSize, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});

/* 
 * 14. Packaging <--> Size (Packaging hasMany, Size belongsTo)
 */
EuropeanSourcingSize.belongsTo(EuropeanSourcingPackaging, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});
EuropeanSourcingPackaging.hasMany(EuropeanSourcingSize, {
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
});

// Exporter tous les modèles et sequelize
export {
  sequelize,
  EuropeanSourcingCaracteristique,
  EuropeanSourcingCategory,
  EuropeanSourcingFournisseur,
  EuropeanSourcingFournisseurProfile,
  EuropeanSourcingImage,
  EuropeanSourcingMarque,
  EuropeanSourcingPackaging,
  EuropeanSourcingPrice,
  EuropeanSourcingProduct,
  EuropeanSourcingProductFamily,
  EuropeanSourcingProductQuantity,
  EuropeanSourcingSize,
};


