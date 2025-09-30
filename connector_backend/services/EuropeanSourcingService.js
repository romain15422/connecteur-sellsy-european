import axios from 'axios';
import { config } from 'dotenv';
import sequelize from '../config/database.js';
import moment from 'moment';
import logger from '../logger.js';

import SellsyApiService from './SellsyApiService.js';

import ProductRepository from '../repositories/ProductRepository.js';
import CaracteristiqueRepository from '../repositories/CaracteristiqueRepository.js';
import CategoryRepository from '../repositories/CategoryRepository.js';
import FournisseurRepository from '../repositories/FournisseurRepository.js';
import FournisseurProfileRepository from '../repositories/FournisseurProfileRepository.js';
import PackagingRepository from '../repositories/PackagingRepository.js';
import SizeRepository from '../repositories/SizeRepository.js';
import PriceRepository from '../repositories/PriceRepository.js';
import MarqueRepository from '../repositories/MarqueRepository.js';
import ImageRepository from '../repositories/ImageRepository.js';
import ProductFamilyRepository from '../repositories/ProductFamilyRepository.js';
import ProductQuantityRepository from '../repositories/ProductQuantityRepository.js';

config();

class europeanSourcingService {
  
  // Fonction utilitaire pour pause avec logs de progression
  async waitWithProgress(durationMs, reason) {
    const startTime = Date.now();
    const endTime = startTime + durationMs;
    const totalHours = durationMs / (1000 * 60 * 60);
    
    logger.info(`⏳ DÉBUT DE LA PAUSE: ${reason}`);
    logger.info(`⏳ Durée: ${totalHours}h - Fin prévue: ${new Date(endTime).toLocaleString()}`);
    
    // Log de progression toutes les 30 minutes
    const progressInterval = setInterval(() => {
      const now = Date.now();
      const remaining = endTime - now;
      const elapsedHours = (now - startTime) / (1000 * 60 * 60);
      const remainingHours = remaining / (1000 * 60 * 60);
      
      if (remaining > 0) {
        logger.info(`⏳ PROGRESSION: ${elapsedHours.toFixed(1)}h écoulées, ${remainingHours.toFixed(1)}h restantes`);
      }
    }, 30 * 60 * 1000); // Toutes les 30 minutes
    
    await new Promise(resolve => setTimeout(resolve, durationMs));
    
    clearInterval(progressInterval);
    logger.info(`✅ FIN DE LA PAUSE après ${totalHours}h`);
  }
  async fetchAndStoreData( { checkpoint = 0, attempts = 0 } = {}) {
    const MAX_ATTEMPTS = 15;
  
    
    let headers = {
      'x-auth-token': process.env.EUROPEAN_SOURCING_API_KEY,
      'Content-Type': 'application/json',
    };

    await SellsyApiService.initializeSellsyData();

    let scrollId = null;
    let hasMoreData = true;
    let isFirstRequest = true;
    let currentPage = 0;
    let lastPage = 0;
    let initialLastPage = 0; // Pour détecter les changements de pagination
    let pageChangeDetected = false;

    const run = async () => {
      while (hasMoreData) {
        // 🔍 DEBUG: Log au début de chaque itération de la boucle
        logger.info(`🔍 DÉBUT ITÉRATION - hasMoreData: ${hasMoreData}, currentPage sera: ${currentPage + 1}`);

        currentPage++;
        logger.info(`Récupération des données de la page ${currentPage}...`);
        let dataToSend = {};

        if (isFirstRequest) {
          // Première requête
          dataToSend = {
            lang: 'fr',
            limit: 50,
          };
          isFirstRequest = false;
        } else {
          // Requêtes suivantes
          dataToSend = {
            scroll_id: scrollId,
          };
        }
        let response = await axios.post(
          'https://product-api.europeansourcing.com/api/v1.1/search/scroll',
          dataToSend,
          {
            headers,
          }
        );

        if (response.status === 500) {
          logger.error('Erreur 500 détectée :', response.data);
        }
        
        let data = response.data;
        scrollId = data.pagination?.scroll_id;
        lastPage = data.pagination?.last;
        
        // � DÉTECTION DE CHANGEMENT DE PAGINATION
        if (initialLastPage === 0) {
          initialLastPage = lastPage;
          logger.info(`📊 PAGINATION INITIALE: ${initialLastPage} pages détectées`);
        } else if (lastPage !== initialLastPage && !pageChangeDetected) {
          pageChangeDetected = true;
          logger.warn(`🚨 CHANGEMENT DE PAGINATION DÉTECTÉ!`);
          logger.warn(`🚨 Avant: ${initialLastPage} pages → Maintenant: ${lastPage} pages`);
          // Pause de 6 heures avec logs de progression
          const sixHours = 6 * 60 * 60 * 1000;
          await this.waitWithProgress(sixHours, `Changement de pagination détecté (${initialLastPage} → ${lastPage} pages)`);
          
          logger.info(`⏰ FIN DE LA PAUSE - Vérification de l'état de la pagination...`);
          
          // Test pour voir si la pagination est revenue normale
          let testResponse = await axios.post(
            'https://product-api.europeansourcing.com/api/v1.1/search/scroll',
            { lang: 'fr', limit: 50 },
            { headers }
          );
          
          let testLastPage = testResponse.data.pagination?.last;
          logger.info(`🔍 TEST POST-PAUSE: ${testLastPage} pages détectées`);
          
          if (testLastPage === initialLastPage) {
            logger.info(`✅ PAGINATION REVENUE NORMALE (${testLastPage} pages)`);
            logger.info(`🔄 REPRISE DU SCROLL À LA PAGE ${checkpoint || currentPage}`);
            // On continue avec le checkpoint existant
          } else {
            logger.warn(`⚠️ PAGINATION TOUJOURS DIFFÉRENTE (${testLastPage} vs ${initialLastPage})`);
            logger.warn(`🔄 REDÉMARRAGE COMPLET AVEC LA NOUVELLE PAGINATION`);
            // Reset complet pour recommencer avec la nouvelle pagination
            scrollId = null;
            isFirstRequest = true;
            currentPage = 0;
            initialLastPage = testLastPage;
            pageChangeDetected = false;
            continue;
          }
        }
        
        // �🔍 DEBUG: Log des valeurs critiques
        logger.info(`🔍 DEBUG - currentPage: ${currentPage}, lastPage: ${lastPage}, checkpoint: ${checkpoint}, hasMoreData: ${hasMoreData}`);
        
        const skipInsertionUntil = checkpoint;
        
        // ✅ FIX: S'arrêter seulement quand on atteint la vraie fin ET qu'on n'est plus en mode skip
        if(currentPage === lastPage){
          if(skipInsertionUntil === 0 || currentPage >= skipInsertionUntil) {
            // On s'arrête seulement si :
            // - Pas de skip en cours (skipInsertionUntil = 0) OU
            // - On a déjà dépassé la page de reprise (currentPage >= skipInsertionUntil)
            logger.info(`🚨 CONDITION DE FIN DÉCLENCHÉE: currentPage (${currentPage}) === lastPage (${lastPage})`);
            hasMoreData = false;
            logger.info(`🚨 hasMoreData mis à false. Prochaine boucle while va s'arrêter !`);
          } else {
            // On est en mode skip et lastPage < skipInsertionUntil
            // Cela signifie que l'API a moins de pages que prévu
            logger.warn(`⚠️ PROBLÈME: lastPage (${lastPage}) < skipInsertionUntil (${skipInsertionUntil})`);
            logger.warn(`⚠️ L'API n'a que ${lastPage} pages, mais on devait reprendre à la page ${skipInsertionUntil}`);
            
            if (pageChangeDetected) {
              logger.warn(`🔄 CHANGEMENT DE PAGINATION DÉTECTÉ - Le checkpoint ${skipInsertionUntil} n'est plus valide`);
              logger.warn(`🔄 REDÉMARRAGE COMPLET avec la nouvelle pagination de ${lastPage} pages`);
              // Reset complet et redémarrage
              scrollId = null;
              isFirstRequest = true;
              currentPage = 0;
              initialLastPage = lastPage;
              pageChangeDetected = false;
              continue;
            } else {
              logger.warn(`⚠️ Arrêt forcé car le checkpoint semble invalide.`);
              hasMoreData = false;
            }
          }
        }
        
        if (currentPage < skipInsertionUntil) {
          logger.info(
            `Page ${currentPage} déjà traitée (on attend d’atteindre la page ${skipInsertionUntil}).`
          );
          await new Promise((resolve) => setTimeout(resolve, 500));
          continue;
        }

        //Faore une transaction pour chaque batch de produits
        let transaction = await sequelize.transaction();
        try {
          for (let productData of data.products) {
            // Vérifier si la famille de produits existe déjà
            let productFamily = await ProductFamilyRepository.findById(productData.project.id, { transaction });
            if (productFamily) {
              // Mettre à jour la famille de produits existante
              let fieldsToUpdate = {};

              if (productFamily.marquable !== productData.has_marking) {
                fieldsToUpdate.marquable = productData.has_marking;
              }
              if (productFamily.key !== productData.project_key) {
                fieldsToUpdate.key = productData.project_key;
              }
              if (productFamily.created_at !== productData.created_at) {
                fieldsToUpdate.created_at = productData.created_at;
              }
              if (productFamily.code_douanier !== productData.union_customs_code) {
                fieldsToUpdate.code_douanier = productData.union_customs_code;
              }
              if (productFamily.updated_at !== productData.updated_at) {
                fieldsToUpdate.updated_at = productData.updated_at;
              }
              if (productFamily.last_indexed_at !== productData.last_indexed_at) {
                fieldsToUpdate.last_indexed_at = productData.last_indexed_at;
              }
              if (productFamily.country_of_origin !== productData.country_of_origin) {
                fieldsToUpdate.country_of_origin = productData.country_of_origin;
              }
              if (productFamily.main_product_image_id !== productData.main_product_image_id) {
                fieldsToUpdate.main_product_image_id = productData.main_product_image_id;
              }
              if (productFamily.main_category_id !== productData.main_category_id) {
                fieldsToUpdate.main_category_id = productData.main_category_id;
              }
              if (productFamily.best_variant_id !== productData.best_variant_id) {
                fieldsToUpdate.best_variant_id = productData.best_variant_id;
              }
              if (productFamily.main_variant_id !== productData.main_variant_id) {
                fieldsToUpdate.main_variant_id = productData.main_variant_id;
              }
              if (productFamily.internal_reference !== productData.internal_reference) {
                fieldsToUpdate.internal_reference = productData.internal_reference;
              }
              if (productFamily.product_order !== productData.product_order) {
                fieldsToUpdate.product_order = productData.product_order;
              }

              if (Object.keys(fieldsToUpdate).length > 0) {
                await productFamily.update(fieldsToUpdate, { transaction });
              }
            } else {
              // Créer la famille de produits
              productFamily = await ProductFamilyRepository.createProductFamily(
                {
                  id: productData.project.id,
                  marquable: productData.has_marking,
                  key: productData.project_key,
                  created_at: productData.created_at,
                  code_douanier: productData.union_customs_code,
                  updated_at: productData.updated_at,
                  last_indexed_at: productData.last_indexed_at,
                  country_of_origin: productData.country_of_origin,
                  main_product_image_id: productData.main_product_image_id,
                  main_category_id: productData.main_category_id,
                  best_variant_id: productData.best_variant_id,
                  main_variant_id: productData.main_variant_id,
                  internal_reference: productData.internal_reference,
                  product_order: productData.product_order,
                },
                { transaction }
              );
            }
            // Gestion du fournisseur principal
            let fournisseur = await FournisseurRepository.findById(productData.supplier.id, { transaction });
            if (fournisseur != null) {
              // Mettre à jour les fournisseurs existant
              let fieldsToUpdateFournisseur = {};

              if (fournisseur.vat_identification_number !== productData.supplier.vat_identification_number) {
                fieldsToUpdateFournisseur.vat_identification_number = productData.supplier.vat_identification_number;
              }
              if (fournisseur.legal_name !== productData.supplier.legal_name) {
                fieldsToUpdateFournisseur.legal_name = productData.supplier.legal_name;
              }
              if (fournisseur.slug !== productData.supplier.slug) {
                fieldsToUpdateFournisseur.slug = productData.supplier.slug;
              }
              if (fournisseur.name !== productData.supplier.name) {
                fieldsToUpdateFournisseur.name = productData.supplier.name;
              }
              if (Object.keys(fieldsToUpdateFournisseur).length > 0) {
                await fournisseur.update(fieldsToUpdateFournisseur, { transaction });
              }
            } else {
              // Créer le fournisseur
              fournisseur = await FournisseurRepository.createFournisseur(
                {
                  id: productData.supplier.id,
                  vat_identification_number: productData.supplier.vat_identification_number,
                  legal_name: productData.supplier.legal_name,
                  slug: productData.supplier.slug,
                  name: productData.supplier.name,
                },
                { transaction }
              );
            }
            // Associer la famille de produits au fournisseur
            await productFamily.setFournisseur(fournisseur, { transaction });
            // Parcours et création des profils de fournisseur associés
            for (let profileData of productData.supplier.supplier_profiles || []) {
              // Vérifier si le profil de fournisseur existe déjà
              let fournisseurProfile = await FournisseurProfileRepository.findById(profileData.id, { transaction });
              if (fournisseurProfile) {
                // Mettre à jour le profil existant
                let fieldsToUpdateFournisseurProfile = {};

                if (fournisseurProfile.country_code !== profileData.country_code) {
                  fieldsToUpdateFournisseurProfile.country_code = profileData.country_code;
                }
                if (fournisseurProfile.address_line1 !== profileData.address_line1) {
                  fieldsToUpdateFournisseurProfile.address_line1 = profileData.address_line1;
                }
                if (fournisseurProfile.address_line2 !== profileData.address_line2) {
                  fieldsToUpdateFournisseurProfile.address_line2 = profileData.address_line2;
                }
                if (fournisseurProfile.locality !== profileData.locality) {
                  fieldsToUpdateFournisseurProfile.locality = profileData.locality;
                }
                if (fournisseurProfile.postal_code !== profileData.postal_code) {
                  fieldsToUpdateFournisseurProfile.postal_code = profileData.postal_code;
                }
                if (fournisseurProfile.name !== profileData.name) {
                  fieldsToUpdateFournisseurProfile.name = profileData.name;
                }
                if (Object.keys(fieldsToUpdateFournisseurProfile).length > 0) {
                  await fournisseurProfile.update(fieldsToUpdateFournisseurProfile, { transaction });
                }  
              } else {
                // Créer le profil de fournisseur
                fournisseurProfile = await FournisseurProfileRepository.createFournisseurProfile(
                  {
                    id: profileData.id,
                    country_code: profileData.country_code,
                    address_line1: profileData.address_line1,
                    address_line2: profileData.address_line2,
                    locality: profileData.locality,
                    postal_code: profileData.postal_code,
                    name: profileData.name,
                  },
                  { transaction }
                );
              }
              // Associer le profil au fournisseur
              await fournisseurProfile.setFournisseur(fournisseur, { transaction });
            }
            // Gestion des catégories
            for (let categoryData of productData.categories || []) {
              // Vérifier si la catégorie existe déjà
              let category = await CategoryRepository.findById(categoryData.id, { transaction });
              if (category) {
                // Mettre à jour la catégorie existante
                let fieldsToUpdateCategory = {};

                if (category.parent_id !== categoryData.parent_id) {
                  fieldsToUpdateCategory.parent_id = categoryData.parent_id;
                }
                if (category.full_hierarchy_name !== categoryData.full_hierarchy_name) {
                  fieldsToUpdateCategory.full_hierarchy_name = categoryData.full_hierarchy_name;
                }
                if (category.name !== categoryData.name) {
                  fieldsToUpdateCategory.name = categoryData.name;
                }
                if (category.slug !== categoryData.slug) {
                  fieldsToUpdateCategory.slug = categoryData.slug;
                }
               
                if (Object.keys(fieldsToUpdateCategory).length > 0) {
                  await category.update(fieldsToUpdateCategory, { transaction });
                }  
              } else {
                // Créer la catégorie
                category = await CategoryRepository.createCategory(
                  {
                    id: categoryData.id,
                    parent_id: categoryData.parent_id,
                    full_hierarchy_name: categoryData.full_hierarchy_name,
                    name: categoryData.name,
                    slug: categoryData.slug,
                  },
                  { transaction }
                );
              }
              await productFamily.addCategory(category, { transaction });
            }
            // Gestion de la marque
            let brandData = productData.brand;
            let marque = null;
            if (brandData) {
              // Vérifier si la marque existe déjà
              marque = await MarqueRepository.findById(brandData.id, { transaction });
              if (marque) {
                // Mettre à jour la marque existante
                let fieldsToUpdateMarque = {};

                if (marque.name !== brandData.name) {
                  fieldsToUpdateMarque.name = brandData.name;
                }
                if (marque.suffix !== brandData.suffix) {
                  fieldsToUpdateMarque.suffix = brandData.suffix;
                }
                if (marque.slug !== brandData.slug) {
                  fieldsToUpdateMarque.slug = brandData.slug;
                }

                if (Object.keys(fieldsToUpdateMarque).length > 0) {
                  await marque.update(fieldsToUpdateMarque, { transaction });
                }  
              } else {
                // Créer la marque
                marque = await MarqueRepository.createMarque(
                  {
                    id: brandData.id,
                    name: brandData.name,
                    suffix: brandData.suffix,
                    slug: brandData.slug,
                  },
                  { transaction }
                );
              }
              // Gestion du logo de la marque (Image)
              if (brandData.logo) {
                // Vérifier si l'image existe déjà
                let logoImage = await ImageRepository.findById(brandData.logo.id, { transaction });
                if (logoImage) {
                  // Mettre à jour l'image existante
                  let fieldsToUpdateLogoImage = {};
                
                  if (logoImage.original_filename !== brandData.logo.original_filename) {
                    fieldsToUpdateLogoImage.original_filename = brandData.logo.original_filename;
                  }
                  if (logoImage.url !== brandData.logo.url) {
                    fieldsToUpdateLogoImage.url = brandData.logo.url;
                  }

                  if (Object.keys(fieldsToUpdateLogoImage).length > 0) {
                    await logoImage.update(fieldsToUpdateLogoImage, { transaction });
                  }  
                } else {
                  // sinon créer l'image
                  if (brandData.logo.id != null) {
                    logoImage = await ImageRepository.createImage(
                      {
                        id: brandData.logo.id,
                        original_filename: brandData.logo.original_filename,
                        url: brandData.logo.url,
                      },
                      { transaction }
                    );
                  }
                }

                // Mettre à jour la marque avec l'ID de l'image
                if (brandData.logo.id != null) {
                  await marque.update(
                    {
                      logo_id: logoImage.id,
                    },
                    { transaction }
                  );
                }
              }
              // Associer la marque à la famille de produits
              await productFamily.setMarque(marque, { transaction });
            }
            // Parcours de tous les variants
            for (let variantData of productData.variants) {
              let isNewProduct = false;
              let isUpdatedProduct = false;
              // Vérifier si le produit existe déjà
              let product = await ProductRepository.findById(variantData.id, { transaction });
              if (product) {
                // Mettre à jour le produit existant
                let fieldsToProduct = {};
    
                if (product.reference_fournisseur !== variantData.supplier_reference) {
                  fieldsToProduct.reference_fournisseur = variantData.supplier_reference;
                  isUpdatedProduct = true;
                }
                if (product.last_price_update !== variantData.last_price_update) {
                  fieldsToProduct.last_price_update = variantData.last_price_update;
                  isUpdatedProduct = true;
                }
                if (product.has_empreinte_carbone !== variantData.has_carbon_footprint) {
                  fieldsToProduct.empreinte_carbone = variantData.has_carbon_footprint;
                  isUpdatedProduct = true;
                }
                if (product.description !== variantData.description) {
                  fieldsToProduct.description = variantData.description;
                  isUpdatedProduct = true;
                }
                if (product.is_main_variant !== variantData.is_main_variant) {
                  fieldsToProduct.is_main_variant = variantData.is_main_variant;
                  isUpdatedProduct = true;
                }
                if (product.marking_additional_information !== variantData.marking_additional_information) {
                  fieldsToProduct.marking_additional_information = variantData.marking_additional_information;
                  isUpdatedProduct = true;
                }
                if (product.poids_net !== variantData.net_weight) {
                  fieldsToProduct.poids_net = variantData.net_weight;
                  isUpdatedProduct = true;
                }
                if (product.poids_brut !== variantData.gross_weight) {
                  fieldsToProduct.poids_brut = variantData.gross_weight;
                  isUpdatedProduct = true;
                }
                if (product.main_variant_image_id !== variantData.main_variant_image_id) {
                  fieldsToProduct.main_variant_image_id = variantData.main_variant_image_id;
                  isUpdatedProduct = true;
                }
                if (product.dpp_id !== variantData.dpp_id) {
                  fieldsToProduct.dpp_id = variantData.dpp_id;
                  isUpdatedProduct = true;
                }
                if (product.stock !== variantData.stock) {
                  fieldsToProduct.stock = variantData.stock;
                  isUpdatedProduct = true;
                }
                if (product.raw_description !== variantData.raw_description) {
                  fieldsToProduct.raw_description = variantData.raw_description;
                  isUpdatedProduct = true;
                }
                if (product.internal_reference !== variantData.internal_reference) {
                  fieldsToProduct.internal_reference = variantData.internal_reference;
                  isUpdatedProduct = true;
                }
                if (product.name !== variantData.name) {
                  fieldsToProduct.name = variantData.name;
                  isUpdatedProduct = true;
                }
                if (product.mandatory_marking !== variantData.mandatory_marking) {
                  fieldsToProduct.mandatory_marking = variantData.mandatory_marking;
                  isUpdatedProduct = true;
                }
                if (product.reference_interne !== variantData.internal_reference) {
                  fieldsToProduct.reference_interne = variantData.internal_reference;
                  isUpdatedProduct = true;
                }
                if (product.delivery_times_value !== variantData.variant_delivery_times?.[0]?.value) {
                  fieldsToProduct.delivery_times_value = variantData.variant_delivery_times?.[0]?.value;
                  isUpdatedProduct = true;
                }
                
                if (Object.keys(fieldsToProduct).length > 0) {
                  await product.update(fieldsToProduct, { transaction });
                }  
                
              } else {
                isNewProduct = true;
                // Créer le produit
                product = await ProductRepository.createProduct(
                  {
                    id: variantData.id,
                    reference_fournisseur: variantData.supplier_reference,
                    last_price_update: variantData.last_price_update,
                    empreinte_carbone: variantData.has_carbon_footprint,
                    description: variantData.description,
                    is_main_variant: variantData.is_main_variant,
                    marking_additional_information: variantData.marking_additional_information,
                    poids_net: variantData.net_weight,
                    poids_brut: variantData.gross_weight,
                    main_variant_image_id: variantData.main_variant_image_id,
                    dpp_id: variantData.dpp_id,
                    stock: variantData.stock,
                    raw_description: variantData.raw_description,
                    internal_reference: variantData.internal_reference,
                    name: variantData.name,
                    mandatory_marking: variantData.mandatory_marking,
                    reference_interne: variantData.internal_reference,
                    delivery_times_value: variantData.variant_delivery_times?.[0]?.value,
                  },
                  { transaction }
                );
              }
              await product.setProductFamily(productFamily, { transaction });
              // Gestion des caractéristiques du variant
              for (let attributeData of variantData.attributes || []) {
                // Vérifier si la caractéristique existe déjà
                let caracteristique = await CaracteristiqueRepository.findById(attributeData.id, { transaction });
                if (caracteristique) {
                  // Mettre à jour la caractéristique existante
                  let fieldsToUpdateCaracteristique = {};
                
                  if (caracteristique.type !== attributeData.type) {
                    fieldsToUpdateCaracteristique.type = attributeData.type;
                    isUpdatedProduct = true;
                  }
                  if (caracteristique.value !== attributeData.value) {
                    fieldsToUpdateCaracteristique.value = attributeData.value;
                    isUpdatedProduct = true;
                  }
                  if (caracteristique.slug !== attributeData.slug) {
                    fieldsToUpdateCaracteristique.slug = attributeData.slug;
                    isUpdatedProduct = true;
                  }
                  if (caracteristique.additionnal_text_data !== attributeData.additionnal_text_data) {
                    fieldsToUpdateCaracteristique.additionnal_text_data = attributeData.additionnal_text_data;
                    isUpdatedProduct = true;
                  }
                  if (caracteristique.name !== attributeData.attribute_group.name) {
                    fieldsToUpdateCaracteristique.name = attributeData.attribute_group.name;
                    isUpdatedProduct = true;
                  }
                  if (caracteristique.multiple_type !== attributeData.attribute_group.id) {
                    fieldsToUpdateCaracteristique.multiple_type = attributeData.attribute_group.id;
                    isUpdatedProduct = true;
                  }
                  if (caracteristique.parent_id !== attributeData.parent_id) {
                    fieldsToUpdateCaracteristique.parent_id = attributeData.parent_id;
                    isUpdatedProduct = true;
                  }
                  if (caracteristique.attr_position !== attributeData.attr_position) {
                    fieldsToUpdateCaracteristique.attr_position = attributeData.attr_position;
                    isUpdatedProduct = true;
                  }
                  if (caracteristique.full_hierarchy_value !== attributeData.full_hierarchy_value) {
                    fieldsToUpdateCaracteristique.full_hierarchy_value = attributeData.full_hierarchy_value;
                    isUpdatedProduct = true;
                  }
                  if (caracteristique.group !== attributeData.attribute_group.aggregable) {
                    fieldsToUpdateCaracteristique.group = attributeData.attribute_group.aggregable;
                    isUpdatedProduct = true;
                  }
                  if (caracteristique.group_additionnal_text_data_type !== attributeData.attribute_group.additional_text_data_type) {
                    fieldsToUpdateCaracteristique.group_additionnal_text_data_type = attributeData.attribute_group.additional_text_data_type;
                    isUpdatedProduct = true;
                  }
                  if (caracteristique.group_name !== attributeData.attribute_group.name) {
                    fieldsToUpdateCaracteristique.group_name = attributeData.attribute_group.name;
                    isUpdatedProduct = true;
                  }
                  if (caracteristique.group_id !== attributeData.attribute_group.id) {
                    fieldsToUpdateCaracteristique.group_id = attributeData.attribute_group.id;
                    isUpdatedProduct = true;
                  }
                  if (caracteristique.group_slug !== attributeData.attribute_group.slug) {
                    fieldsToUpdateCaracteristique.group_slug = attributeData.attribute_group.slug;
                    isUpdatedProduct = true;
                  }
                  
                  if (Object.keys(fieldsToUpdateCaracteristique).length > 0) {
                    await caracteristique.update(fieldsToUpdateCaracteristique, { transaction });
                  }
                } else {
                  // Créer la caractéristique
                  caracteristique = await CaracteristiqueRepository.createCaracteristique(
                    {
                      id: attributeData.id,
                      type: attributeData.type,
                      value: attributeData.value,
                      slug: attributeData.slug,
                      additionnal_text_data: attributeData.additional_text_data,
                      name: attributeData.attribute_group.name,
                      multiple_type: attributeData.attribute_group.id,
                      parent_id: attributeData.parent_id,
                      attr_position: attributeData.attr_position,
                      full_hierarchy_value: attributeData.full_hierarchy_value,
                      group: attributeData.attribute_group.aggregable,
                      group_additionnal_text_data_type:
                        attributeData.attribute_group.additional_text_data_type,
                      group_name: attributeData.attribute_group.name,
                      group_id: attributeData.attribute_group.id,
                      group_slug: attributeData.attribute_group.slug,
                    },
                    { transaction }
                  );
                }
                await product.addCaracteristique(caracteristique, { transaction });
              }
              // Gestion des packagings du variant
              let packagingData = variantData.variant_packaging;
              if (packagingData) {
                // Vérifier si le packaging existe déjà
                let packaging = await PackagingRepository.findById(packagingData.id, { transaction });
                if (packaging) {
                  // Mettre à jour le packaging existant
                  let fieldsToUpdatePackaging = {};
                
                  if (packaging.inner_quantity !== packagingData.inner_quantity) {
                    fieldsToUpdatePackaging.inner_quantity = packagingData.inner_quantity;
                    isUpdatedProduct = true;
                  }
                  if (packaging.parent_id !== packagingData.parent_id) {
                    fieldsToUpdatePackaging.parent_id = packagingData.parent_id;
                    isUpdatedProduct = true;
                  }
                  if (packaging.poids !== packagingData.weight) {
                    fieldsToUpdatePackaging.poids = packagingData.weight;
                    isUpdatedProduct = true;
                  }
                  if (packaging.type !== packagingData.type) {
                    fieldsToUpdatePackaging.type = packagingData.type;
                    isUpdatedProduct = true;
                  }

                  if (Object.keys(fieldsToUpdatePackaging).length > 0) {
                    await packaging.update(fieldsToUpdatePackaging, { transaction });
                  }  
                } else {
                  // Créer le packaging
                  packaging = await PackagingRepository.createPackaging(
                    {
                      id: packagingData.id,
                      inner_quantity: packagingData.inner_quantity,
                      children_id: packagingData.parent_id,
                      weight: packagingData.weight,
                      type: packagingData.type,
                    },
                    { transaction }
                  );
                }
                await product.setPackaging(packaging, { transaction });
                // Gestion des tailles du packaging
                for (let sizeData of packagingData.variant_packaging_sizes || []) {
                  // Vérifier si la taille existe déjà
                  let size = await SizeRepository.findById(sizeData.id, { transaction });
                  if (size) {
                    // Mettre à jour la taille existante
                    let fieldsToUpdateSize = {};
                
                    if (size.type !== sizeData.type) {
                      fieldsToUpdateSize.type = sizeData.type;
                      isUpdatedProduct = true;
                    }
                    if (size.value !== sizeData.value) {
                      fieldsToUpdateSize.value = sizeData.value;
                      isUpdatedProduct = true;
                    }

                    if (Object.keys(fieldsToUpdateSize).length > 0) {
                      await size.update(fieldsToUpdateSize, { transaction });
                    }
                  } else {
                    // Créer la taille
                    size = await SizeRepository.createSize(
                      {
                        id: sizeData.id,
                        type: sizeData.type,
                        value: sizeData.value,
                      },
                      { transaction }
                    );
                  }
                  // Associer la taille au packaging et au produit
                  await size.setPackaging(packaging, { transaction });
                  await size.setProduct(product, { transaction });
                }
              }
              // Gestion des prix du variant
              for (let priceData of variantData.variant_prices || []) {
                // Vérifier si le prix existe déjà
                let price = await PriceRepository.findById(priceData.id, { transaction });
                if (price) {
                  // Mettre à jour le prix existant
                  let fieldsToUpdatePrice = {};
                
                  if (price.calculation_value !== priceData.calculation_value) {
                    fieldsToUpdatePrice.calculation_value = priceData.calculation_value;
                    isUpdatedProduct = true;
                  }
                  if (price.max_quantity !== priceData.to_quantity) {
                    fieldsToUpdatePrice.max_quantity = priceData.to_quantity;
                    isUpdatedProduct = true;
                  }
                  if (price.min_quantity !== priceData.from_quantity) {
                    fieldsToUpdatePrice.min_quantity = priceData.from_quantity;
                    isUpdatedProduct = true;
                  }
                  if (price.reduced_value !== priceData.reduced_value) {
                    fieldsToUpdatePrice.reduced_value = priceData.reduced_value;
                    isUpdatedProduct = true;
                  }
                  if (price.value !== priceData.value) {
                    fieldsToUpdatePrice.value = priceData.value;
                    isUpdatedProduct = true;
                  }

                  if (Object.keys(fieldsToUpdatePrice).length > 0) {
                    await price.update(fieldsToUpdatePrice, { transaction });
                  }
                } else {
                  // Créer le prix
                  price = await PriceRepository.createPrice(
                    {
                      id: priceData.id,
                      calculation_value: priceData.calculation_value,
                      max_quantity: priceData.to_quantity,
                      min_quantity: priceData.from_quantity,
                      reduced_value: priceData.reduced_value,
                      value: priceData.value,
                    },
                    { transaction }
                  );
                }
                // Associer le prix au produit
                await price.setProduct(product, { transaction });
              }
              // Gestion des images du variant
              for (let imageData of variantData.variant_images || []) {
                // Vérifier si l'image existe déjà
                let image = await ImageRepository.findById(imageData.id, { transaction });
                if (image) {
                  // Mettre à jour l'image existante
                  let fieldsToUpdateImage = {};
                
                  if (image.original_filename !== imageData.original_filename) {
                    fieldsToUpdateImage.original_filename = imageData.original_filename;
                    isUpdatedProduct = true;
                  }
                  if (image.url !== imageData.url) {
                    fieldsToUpdateImage.url = imageData.url;
                    isUpdatedProduct = true;
                  }

                  if (Object.keys(fieldsToUpdateImage).length > 0) {
                    await image.update(fieldsToUpdateImage, { transaction });
                  }
                } else {
                  // Créer l'image si l'id est définie
                  if (imageData.id != null) {
                    image = await ImageRepository.createImage(
                      {
                        id: imageData.id,
                        original_filename: imageData.original_filename,
                        url: imageData.url,
                      },
                      { transaction }
                    );
                  }
                }
                // Associer l'image au produit
                await image.setProduct(product, { transaction });
              }
              // Gestion des quantités minimales du variant
              for (let quantityData of variantData.variant_minimum_quantities || []) {
                // Création d'un identifiant unique pour chaque quantité
                let quantityId = `${variantData.id}-${
                  quantityData.supplier_profile?.id || 0
                }`;
                // Vérifier si la quantité existe déjà
                let productQuantity = await ProductQuantityRepository.findById(quantityId, { transaction });
                if (productQuantity) {
                  // Mettre à jour la quantité existante
                  let fieldsToUpdateProductQuantity = {};
                  if (productQuantity.value !== quantityData.value) {
                    fieldsToUpdateProductQuantity.value = quantityData.value;
                    isUpdatedProduct = true;
                  }
                  if (Object.keys(fieldsToUpdateProductQuantity).length > 0) {
                    await productQuantity.update(fieldsToUpdateProductQuantity, { transaction });
                  }
                } else {
                  // Créer la quantité
                  productQuantity = await ProductQuantityRepository.createProductQuantity(
                    {
                      id: quantityId,
                      value: quantityData.value,
                    },
                    { transaction }
                  );
                }
                // Associer la quantité au produit
                await productQuantity.setProduct(product, { transaction });
                if (quantityData.supplier_profile) {
                  let fournisseurProfile = await FournisseurProfileRepository.findById(quantityData.supplier_profile.id, { transaction });
                  if (fournisseurProfile) {
                    await productQuantity.setFournisseurProfile(fournisseurProfile, {
                      transaction,
                    });
                  }
                }
              }
              // Récupération des catégories
              let categoriesForSellsy = await CategoryRepository.findAll({ transaction });
              // Envoi des data vers SellsyService
              if(isNewProduct === true){
                isUpdatedProduct = false;
              }
              if(isUpdatedProduct === true || isNewProduct === true){
                await SellsyApiService.prepareDataForSellsy(variantData, productData, categoriesForSellsy);
              }
            }
          }
          await transaction.commit();
          logger.info(`Batch (page ${currentPage}) inséré/mis à jour avec succès.`);
          if (checkpoint && currentPage === checkpoint) {
            attempts = 0;
            checkpoint = 0;
          }
        } catch (error) {
          await transaction.rollback();
          logger.error('Erreur lors de l’insertion/mise à jour des données :', error);
        }
      }
      logger.info(`🏁 SORTIE DE LA BOUCLE WHILE - hasMoreData: ${hasMoreData}, currentPage final: ${currentPage}, lastPage: ${lastPage}`);
      logger.info('Toutes les données ont été insérées/mises à jour avec succès.');
    }
    
    try {
      await run();
    }
    catch (error) {
      const status = error?.response?.status;
      const body   = error?.response?.data;
      logger.error(
        'Erreur lors de la récupération des données : %s body=%j',
        status || error?.message, body
      );

      const failedPage = currentPage > 0 ? currentPage : (checkpoint || 1);
      checkpoint = Math.max(checkpoint, failedPage);

      attempts += 1;

      if (attempts <= MAX_ATTEMPTS) {
        logger.info("Attente de 1 minute avant de réessayer...");
        await new Promise(resolve => setTimeout(resolve, 60000));

        logger.info(
          `Reprise du processus de récupération à la page ${checkpoint} `
          + `(tentative #${attempts}/${MAX_ATTEMPTS}).`
        );

        return this.fetchAndStoreData({ checkpoint, attempts });
      } else {
        logger.warn(
          `Nombre maximum de tentatives (${MAX_ATTEMPTS}) atteint pour la page ${checkpoint}. `
          + `Redémarrage à la page 1.`
        );

        return this.fetchAndStoreData({ checkpoint: 0, attempts: 0 });
      }
    }
  }

  async deleteObsoleteData() {
    let headers = {
      'x-auth-token': process.env.EUROPEAN_SOURCING_API_KEY,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };

    try {
      let lastExecutionDate = moment().subtract(30, 'days').format('YYYY-MM-DD');
      let response = await axios.get(`https://product-api.europeansourcing.com/api/v1.1/products/deletedAfter/${lastExecutionDate}`, { headers });
      
      let deletedProducts = response.data;
      let i = 0;
      
      if (deletedProducts && deletedProducts.length > 0) {
        const uniqueProducts = deletedProducts.reduce((acc, product) => {
          if (product.internal_reference && !acc.find(p => p.internal_reference === product.internal_reference)) {
            acc.push(product);
          }
          return acc;
        }, []);
        
        logger.info(`Suppression des produits obsolètes depuis la date : ${lastExecutionDate}`);
        logger.info(`${deletedProducts.length} entrées reçues de l'API (avec doublons), ${uniqueProducts.length} produits uniques à traiter`);
        
        for (let product of uniqueProducts) {
          if(product.internal_reference){
            await ProductFamilyRepository.deleteByRefInterne(product.internal_reference);
            const sellsyProductId = await SellsyApiService.getProductIdsByInternalReference(product.internal_reference);
            logger.info(`Suppression produit ${product.internal_reference} : ${sellsyProductId.length} référence(s) Sellsy trouvée(s)`);
            
            for (let id of sellsyProductId) {
              if(id){
                let refs = await SellsyApiService.getReferenceAndReferenceVariantEuropeanFromProductId(id);
                await SellsyApiService.ArchivingSellsyProduct(id);
                if (refs?.reference && refs?.referenceVariantEuropean) {
                  await SellsyApiService.deleteImagesFromPantacom(refs.reference, refs.referenceVariantEuropean);
                }
                i++;
              }
            }
          }
        }
        logger.info(`${uniqueProducts.length} produits obsolètes ont été supprimés de la bdd et ${i} référence(s) ont été archivées dans sellsy.`);
      } else {
        logger.info('Aucun produit obsolète à supprimer.');
      }
    } catch (error) {
      logger.error('Erreur lors de la suppression des produits obsolètes :', error);
    }
    SellsyApiService.DeleteAllArchivedSellsyProducts();
  }
}

export default new europeanSourcingService();