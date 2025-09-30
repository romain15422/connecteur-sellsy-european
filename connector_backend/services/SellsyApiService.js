import axios from 'axios';
import SellsyAuthService from './SellsyAuthService.js';
import FormData from 'form-data';
import fsPromises from 'fs/promises';
import fs from 'fs';
import path from 'path';
import os, { type } from 'os';
import logger from '../logger.js';
import { col } from 'sequelize';

class SellsyService {
  constructor() {
    this.apiUrlV2 = 'https://api.sellsy.com/v2';
    this.apiUrlV1 = 'https://apifeed.sellsy.com/0/';

    this.sellsyCategories = {};
    this.sellsyUnits = {};
    this.sellsyCurrencies = {};
    this.sellsyCustomFields = {};

    this.dataForSellsyCreate = [];
    this.dataForSellsyUpdate = [];

    this.requestQueue = [];
    this.isProcessingQueue = false;
    this.maxRequestsPerSecond = 5;
    this.intervalMs = 1000; // 1 seconde
    this.requestTimestamps = [];
    this.tokenPantacom =  process.env.TOKEN_PANTACOM;
    this.dataHaveNewDevis = false;
    this.dataOldDevisIds = [];
    this.dataDevisProducts = [];
  }

  // Méthode pour ajouter une requête à la file d'attente
  enqueueRequest(fn) {
    return new Promise((resolve, reject) => {
      this.requestQueue.push({ fn, resolve, reject });
      this.processQueue();
    });
  }

  // Méthode pour traiter la file d'attente
  async processQueue() {
    if (this.isProcessingQueue) {
      return;
    }
    this.isProcessingQueue = true;

    while (this.requestQueue.length > 0) {
      let now = Date.now();

      // il faut supprimer les timestamps qui sont plus vieux que 1 seconde
      this.requestTimestamps = this.requestTimestamps.filter(
        (timestamp) => now - timestamp < this.intervalMs
      );

      if (this.requestTimestamps.length >= this.maxRequestsPerSecond) {
        // Attendre jusqu'à ce qu'une requête puisse être envoyée
        let delay = this.intervalMs - (now - this.requestTimestamps[0]);
        await this.sleep(delay);
        continue;
      }

      let { fn, resolve, reject } = this.requestQueue.shift();

      try {
        this.requestTimestamps.push(Date.now());
        let result = await fn();
        resolve(result);
      } catch (error) {
        reject(error);
      }
    }

    this.isProcessingQueue = false;
  }

  sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // Fonction pour envoyer des requêtes à l'API V1 avec rate limiting
  async sendV1Request(method, params) {
    return this.enqueueRequest(async () => {
      return this.withRetry(async () => {
        let accessToken = await SellsyAuthService.getValidAccessToken();

        let data = {
          request: 1,
          io_mode: 'json',
          do_in: JSON.stringify({
            method,
            params,
          }),
        };

        let url = this.apiUrlV1;

        let headers = {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Bearer ${accessToken}`,
        };

        try {
          let formData = new URLSearchParams(data).toString();

          let response = await axios.post(url, formData, { headers });
          if (response.data.status === 'error') {
            logger.error("Erreur Sellsy (statut 'error') :", JSON.stringify(response.data, null, 2));
            throw new Error(
              typeof response.data.error === 'string'
                ? response.data.error
                : JSON.stringify(response.data.error)
            );
          }
          return response.data.response;
        } catch (err) {
            if (err.response) {
            logger.error("Erreur HTTP Sellsy:", JSON.stringify(err.response.data, null, 2));
          } else {
            logger.error("Erreur inattendue:", {
              message: err.message,
              stack: err.stack,
            });
          }
          throw err;
        }
      });
    });
  }

  // Fonction pour envoyer des requêtes à l'API V2 avec rate limiting
  async sendV2Request(endpoint, method = 'GET', data = {}) {
    return this.enqueueRequest(async () => {
      return this.withRetry(async () => {
        let accessToken = await SellsyAuthService.getValidAccessToken();

        let config = {
          method,
          url: `${this.apiUrlV2}/${endpoint}`,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
        };
        if (method === 'POST' || method === 'PUT') {
          config.data = data;
        }
        let response = await axios(config);
        return response.data;
      });
    });
  }

  //Fonction pour retry les requetes en cas de code 502
  async withRetry(requestFn, maxRetries = 3, delayMs = 5000) {
    let attempt = 0;
    while (attempt < maxRetries) {
      try {
        return await requestFn();
      } catch (error) {
        let codeError = null;
        // Vérifier d’abord si c'est un ECONNRESET (erreur réseau pure)
        if (error.code === 'ECONNRESET') {
          attempt++;
          console.warn(`ECONNRESET détecté, tentative n°${attempt}...`);
          await this.sleep(delayMs);
          codeError = 'ECONNRESET';
          continue;
        }

        // Sinon vérifier s'il y a un error.response => c'est une réponse HTTP
        if (error.response && [500, 502].includes(error.response.status)) {
          attempt++;
          console.warn(`Erreur ${error.response.status} détectée, tentative n°${attempt}...`);
          await this.sleep(delayMs);
          codeError = error.response.status;
          continue;
        }

        // Si on est ici, c'est un autre type d'erreur => on la renvoie directement
        throw error;
      }
    }
    // Si on a épuisé toutes les tentatives, on affcihe l'erreur
    throw new Error(`Nombre maximum de retries atteint (${codeError} persistante).`);
  }

  // Récupération des unités depuis l'API V2
  async fetchSellsyUnits() {
    try {
      let response = await this.sendV2Request('units');
      let units = response.data;
      let unitMapping = {};
      for (let unit of units) {
        unitMapping[unit.label.toLowerCase()] = unit.id;
      }
      this.sellsyUnits = unitMapping;
      return unitMapping;
    } catch (error) {
      logger.error('Erreur lors de la récupération des unités Sellsy :', error);
      return {};
    }
  }

  // Récupération des devises depuis l'API V2
  async fetchSellsyCurrencies() {
    try {
      let response = await this.sendV2Request('currencies');
      let currencies = response.response;
      this.sellsyCurrencies = currencies;
      return currencies;
    } catch (error) {
      logger.error('Erreur lors de la récupération des devises Sellsy :', error);
      return {};
    }
  }

  // Récupération des champs personnalisés liés aux produits depuis l'API V2
  async fetchSellsyCustomFields() {
    try {
      let response = await this.sendV2Request('custom-fields/search?limit=100', 'POST', {
        filters: {
          related_object: 'item',
        },
      });
      let customFields = response.data;

      // Mapping des codes de champs personnalisés vers leurs IDs
      let customFieldMapping = {};
      for (let customField of customFields) {
        customFieldMapping[customField.code] = customField.id;
      }
      this.sellsyCustomFields = customFieldMapping;
    } catch (error) {
      logger.error('Erreur lors de la récupération des champs personnalisés Sellsy :', error);
    }
  }

  //Récupération des id de product en fonction du custom field internal_reference_european
  async getProductIdsByInternalReference(internalReferenceValue) {
    const cfid = this.sellsyCustomFields['internal-reference-european'];
    if (!cfid) {
      throw new Error("CFID pour 'internal-reference-european' introuvable. Assurez-vous d'avoir appelé fetchSellsyCustomFields et que le champ existe.");
    }
    
    let params = {
      type: 'item',
      order: {
        direction: 'ASC',
        order: 'item_name'
      },
      pagination: {
        pagenum: 1,
        nbperpage: 1000
      },
      search: {
        customfields: [
          {
            cfid: cfid,
            unspecified: 'N',
            value: internalReferenceValue
          }
        ],
        containsMode: 'exact'
      }
    };
    
    let data = await this.sendV1Request('Catalogue.getList', params);
    
    if (!data || !data.result) {
      return [];
    }
    
    let productIds = [];
    let productKeys = Object.keys(data.result);

    for (let key of productKeys) {
      let product = data.result[key];
      productIds.push(product.id);
    }

    return productIds;
  }

  async getProductDataByIdForArchiving(productId) {
    let params = {
      type: 'item',
      id: productId
    };
    let response = await this.sendV1Request('Catalogue.getOne', params);
    let productData = {
      name: response?.name,
      tradename: response?.tradename,
      tradenametonote: response?.tradenametonote,
      unitAmount: response?.unitAmount,
      purchaseAmount: response?.purchaseAmount,
      unit: response?.unit,
      qt: response?.qt,
      unitAmountIsTaxesFree: response?.unitAmountIsTaxesFree,
      taxid: response?.taxid,
      categoryid: response?.categoryid,
      actif: "N",
      taxrate: response?.taxrate,
    };
    return productData;
  }


  async getReferenceAnRefFromProductId(id){
    let params = {
      type: 'item',
      id: id
    };
    let response = await this.sendV1Request('Catalogue.getOne', params);
    let reference = response?.result?.name;
    let name = response?.result?.tradename;
    return {reference, name};
  }

  async getReferenceAndReferenceVariantEuropeanFromProductId(id){
    let params = {
      type: 'item',
      id: id
    };
    let response = await this.sendV1Request('Catalogue.getOne', params);
    let reference = response?.result?.name;
    
    let referenceVariantEuropean = null;
    const customFields = response?.result?.customfields || [];
    for (let field of customFields) {
      const europeanRefCfid = this.sellsyCustomFields['european-article-numbering-european'];
      if (field.cfid === europeanRefCfid && europeanRefCfid) {
        referenceVariantEuropean = field.formatted_value;
        break;
      }
    }
    
    return {reference, referenceVariantEuropean};
  }

  async doesTheProductExist(reference, referenceVariantEuropean) {
    let params = {
      type: 'item',
      order: {
        direction: 'ASC',
        order: 'item_name'
      },
      pagination: {
        pagenum: 1,
        nbperpage: 1000
      },
      search: {
        name: reference,
        containsMode: 'exact',
        actif: 'Y'
      }
    };

    let response = await this.sendV1Request('Catalogue.getList', params);
    let products = response?.result || {};
    let productKeys = Object.keys(products);

    for (let key of productKeys) {

      let product = products[key];
      const customfield = Object.values(product?.customfields ?? {}).find(field => String(field?.cfid) === '110');

      const europeanRef = customfield?.textval ?? null;

      if (product?.name === reference && europeanRef === referenceVariantEuropean) {
        return true;
      }
    }
    return false;
  }

  /**
   * Retourne :
   * {
   *   nombreDeProduits: number,
   *   ref: string,
   *   referenceEuropean: string,
   *   items: Array<{ id: string, ref: string, tradename: string|null, referenceEuropean: string|null }>
   * }
  */

  async getProductsByRefPair(reference, referenceVariantEuropean) {
    const REFERENCE_VARIANT_EUROPEAN_CF_ID = 110;
    const UPDATE_DATE_CF_ID = 98;

    const requestedName = String(reference ?? '').trim();
    const requestedEuropeanVariant = String(referenceVariantEuropean ?? '').trim();

    const collectedItems = [];
    let page = 1;

    const baseParams = {
      type: 'item',
      order: {
        direction: 'ASC', 
        order: 'item_name'
      },
      pagination: {
        pagenum: 1,
        nbperpage: 1000
      },
      search: {
        name: requestedName,
        containsMode: 'exact'
      },
    };

    while (true) {
      let params = { ...baseParams, pagination: { ...baseParams.pagination, pagenum: page } };
      const raw = await this.sendV1Request('Catalogue.getList', params);
      const maybe = raw?.data ?? raw;
      const response = (maybe && typeof maybe === 'object' && 'response' in maybe) ? maybe.response : maybe;
      let products = response?.result || {};
      let productKeys = Object.keys(products);

      for (let key of productKeys) {
        let product = products[key];

        let nameMatches = String(product?.name ?? '').trim() === requestedName;

        let entries = Object.values(product?.customfields || {});
        let referenceEuropeanfield = entries.find(field => String(field?.cfid) === String(REFERENCE_VARIANT_EUROPEAN_CF_ID));
        let europeanVariant = String(referenceEuropeanfield?.textval ?? '').trim();
        let codeMatches = europeanVariant === requestedEuropeanVariant;
        let updateField = entries.find(field => String(field?.cfid) === String(UPDATE_DATE_CF_ID));
        let updateValue = updateField?.timestampval ? Number(updateField.timestampval) : 0;

        if (nameMatches && codeMatches) {
          let productId = String(product?.id ?? product?.itemid ?? key);
          collectedItems.push({ id: productId, update: updateValue });
        }
      }

      const nbPages = Number(response?.infos?.nbpages ?? 1);
      if (!nbPages || page >= nbPages) break;
      page += 1;
    }

    if(collectedItems.length > 1){
      const sorted = [...collectedItems].sort((a, b) => (b.update - a.update) || String(b.id).localeCompare(String(a.id)));
      const keep = sorted[0];
      const toArchive = sorted.slice(1);
      logger.info(
        'Déduplication: %d doublons trouvés pour ref="%s". On garde id=%s (ts=%s). On archive %d restant(s).',
        sorted.length - 1, requestedName, keep.id, keep.update, toArchive.length
      );

      for (const product of toArchive) {
        try {
          logger.info('Archivage du doublon id=%s (ts=%s)', product.id, product.update);
          await this.ArchivingSellsyProduct(product.id);
        } catch (e) {
          logger.error('Échec archivage id=%s: %s', product.id, e?.message || e);
        }
      }
      collectedItems.length = 0;
      collectedItems.push(keep);
    }

    return {
      nombreDeProduits: collectedItems.length,
      ref: requestedName,
      referenceEuropean: requestedEuropeanVariant,
      items: collectedItems,
    };
  }

  async checkIfProductExists(productId) {
    let params = {
      type: 'item',
      id: productId,
    };
    try {
      let response = await this.sendV1Request('Catalogue.getOne', params);
      if (response && response.id) {
        return true;
      }
      return false;
    } catch (error) {
      logger.error('Erreur lors de la vérification de l\'existence du produit par ID:', error);
      return;
    }
  }

  async deleteSellsyProduct(productId) {
    try {
      await this.sendV1Request('Catalogue.delete', {
        type: 'item',
        id: productId,
      });
      logger.info(`Produit ${productId} supprimé de Sellsy.`);
      return;
    } catch (error) {
      logger.error(`Erreur lors de la suppression du produit ${productId} dans Sellsy :`, error);
      throw error;
    }
  }

  // Archivage d'un produit dans Sellsy via l'API V1
  async ArchivingSellsyProduct(productId) {
    try {
      let doesTheProductExist = await this.checkIfProductExists(productId);
      logger.info("doesTheProductExist" ,doesTheProductExist);
      if(doesTheProductExist == true){
        let productData = await this.getProductDataByIdForArchiving(productId);
        await this.sendV1Request('Catalogue.update', {
          type: 'item',
          id: productId,
          item: productData,
        });
        logger.info("produit archivé");
        return;
      }
      return;
    } catch (error) {
      logger.error(`Erreur lors de la l'archivage du produit ${productId} dans Sellsy :`, error);
      throw error;
    }
  }

  
  // Création d'une catégorie dans Sellsy via l'API V1
  async createSellsyCategory(categoryName, parentId = null) {
    try {
      let categoryParams = {
        category: {
          name: categoryName,
        },
      };
      if (parentId) {
        categoryParams.category.parentid = parentId;
      }

      let response = await this.sendV1Request('Catalogue.createCategory', categoryParams);
      let categoryId = response.id;

      // Mise à jour du mapping des catégories
      this.sellsyCategories[categoryName.toLowerCase()] = categoryId;
      return categoryId;
    } catch (error) {
      logger.error(`Erreur lors de la création de la catégorie ${categoryName} dans Sellsy :`, error?.response?.data || error.message || JSON.stringify(error, null, 2));
      throw error;
    }
  }

  // Création d'un produit dans Sellsy via l'API V1
  async createSellsyProduct(productData) {
    try {
      let response = await this.sendV1Request('Catalogue.create', {
        type: 'item',
        item: productData,
      });
      let itemId = response.item_id;
      return itemId;
    } catch (error) {
      logger.error('Erreur lors de la création du produit dans Sellsy :', error?.response?.data || error.message || JSON.stringify(error, null, 2));
      throw error;
    }
  }

  //Update d'un produit dans Sellsy via l'API V1
  async updateSellsyProduct(productId, productData) {
    try {
      let response = await this.sendV1Request('Catalogue.update', {
        type: 'item',
        id: productId,
        item: productData,
      });
      let itemId = response.item_id;
      return itemId;
    } catch (error) {
      logger.error(`Erreur lors de la mise à jour du produit ${productId} dans Sellsy :`, error);
      throw error;
    }
  }

  // Enregistrement des champs personnalisés pour un produit dans Sellsy via l'API V1
  async recordCustomFields(productId, customFieldsValues, slider_url = null, productRef = null) {
    try {
      if (slider_url) {
        let cfid = this.sellsyCustomFields['image-product'];
        if (cfid) {
          customFieldsValues.push({cfid: cfid,value: slider_url});
        }
      }
      let response = await this.sendV1Request('CustomFields.recordValues', {
        linkedtype: 'item',
        linkedid: productId,
        values: customFieldsValues,
      });
      return response;
    } catch (error) {
      logger.error(
        `Erreur lors de l'enregistrement des champs personnalisés pour le produit ${productRef} (ID: ${productId}):`,
        error?.response?.data || error.message || JSON.stringify(error, Object.getOwnPropertyNames(error), 2),
        '\nRequête envoyée:',
        {
          linkedtype: 'item',
          linkedid: productId,
          values: customFieldsValues,
        }
      );
      if (error?.response) {
        logger.error('Détails supplémentaires de la réponse Sellsy:', JSON.stringify(error.response.data, null, 2));
      }
      throw error;
    }
  }

  // Récupération des id, nom des images d'un produit.
  async getProductImages(productId) {
    let params = {
      type: 'item',
      id: productId,
      includeDecli: 'N',
      includeAssociatedItems: 'N',
    };
    let data = await this.sendV1Request('Catalogue.getOne', params);
    if (!data.galery || !Array.isArray(data.galery)) {
      return [];
    }
    let images = data.galery.map(imageItem => ({
      galeryId: imageItem.id,
      fileId: imageItem.file.id,
      fileName: imageItem.file.name
    }));
    return images;
  }
  
  //Fonction pour télécharger une image depuis une URL et la stocker temporairement
  async downloadImageToTemp(url) {
    let response = await axios.get(url, { responseType: 'arraybuffer' });
    // Créer un répertoire temporaire avec await
    let tempDir = await fsPromises.mkdtemp(path.join(os.tmpdir(), 'sellsy-image-'));
    // Déduire l'extension si possible, sinon .jpg par défaut
    let extension = '.jpg';
    let contentType = response.headers['content-type'];
    if (contentType && contentType.includes('image')) {
      let extFromType = contentType.split('/')[1];
      if (extFromType) {
        extension = '.' + extFromType;
      }
    }

    let tempFilePath = path.join(tempDir, 'image' + extension);
    // Écriture du fichier avec await
    await fsPromises.writeFile(tempFilePath, response.data);
    return tempFilePath;
  }

  // Fonction pour ajouter une image à la galerie d'un produit
  async addPictureToGallery(productId, imageUrl, isDefault = 'N', filename = 'image.jpg') {
    return this.enqueueRequest(async () => {
      let accessToken = await SellsyAuthService.getValidAccessToken();
      let imagePath = await this.downloadImageToTemp(imageUrl);
      let formData = new FormData();

      formData.append('request', '1');
      formData.append('io_mode', 'json');
      formData.append('do_in', JSON.stringify({
        method: 'Catalogue.addPictureToGallery',
        params: {
          id: productId,
          isDefault: isDefault
        }
      }));
      formData.append('do_file', fs.createReadStream(imagePath), filename);

      let headers = {
        ...formData.getHeaders(),
        Authorization: `Bearer ${accessToken}`
      };

      let response = await axios.post(this.apiUrlV1, formData, { headers });
      if (response.data.status === 'error') {
        throw new Error(JSON.stringify(response.data.error, null, 2));
      }

      return response.data.response;
    });
  }

  async generateUniqueId() {
    return Date.now().toString(16) + Math.random().toString(16).substring(2,5);
  }

  //foncion pour ajouter l'ensemble des images d'un produit à la galerie
  async addAllPicturesToGallery(productId, images, reference, referenceVariantEuropean, name) {
    let urls = [];
    let imagesNames = [];
    let url_slider = null;
    for (let image of images) {
      let url = this.encodeIfNeeded(image.url);
      let imageName =  await this.generateUniqueId();
      urls.push(url);
      imagesNames.push(imageName);
      try {
        await this.addPictureToGallery(productId, url, image.isDefault, image.original_filename);
      } catch (error) {
        continue;
      }
    }
    await this.sleep(1000);
    let idSlider = await this.generateUniqueId();
    try {
      url_slider = await this.sendImagesToPantacom(reference, referenceVariantEuropean, urls, imagesNames, idSlider, name);
    } catch (err) {
      logger.error("Échec de l'envoi sur prod, annulation dev.");
      throw err;
    }
    try {
      await this.sendImagesToDevPantacom(reference, referenceVariantEuropean, urls, imagesNames, idSlider, name);
    } catch (err) {
      logger.error("Échec de l'envoi sur dev, rollback prod...");
      try {
        await this.deleteImagesFromPantacom(reference, referenceVariantEuropean);
      } catch (rollbackError) {
        logger.error("Rollback échoué sur prod après échec dev !", rollbackError);
      }
      throw err;
    }
    return url_slider;
  }

  async sendImagesToPantacom(reference, referenceVariantEuropean, urls, ImagesNames, idSlider, name) {
    let headers = {
      'x-auth-token': this.tokenPantacom,
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/113.0.0.0 Safari/537.36',
    };
    let dataToSend = {
      "reference": reference,
      "referenceVariantEuropean": referenceVariantEuropean,
      "images": urls,
      "images_names": ImagesNames,
      "slider_id": idSlider,
      "name": name
    };
    try {
      let response = await axios.post('https://pantacom.fr/gestion-images-devis/upload',dataToSend,{headers,});
      let url_slider = response.data.slider_url;
      return url_slider;
    } catch (error) {
      logger.error("Erreur lors de l'envoi des images à Pantacom:", error);
      throw error;
    }
  }

  async sendImagesToDevPantacom(reference, referenceVariantEuropean, urls, ImagesNames, idSlider, name) {
    let headers = {
      'x-auth-token': this.tokenPantacom,
      'Content-Type': 'application/json',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/113.0.0.0 Safari/537.36',
    };
    let dataToSend = {
      "reference": reference,
      "referenceVariantEuropean": referenceVariantEuropean,
      "images": urls,
      "images_names": ImagesNames,
      "slider_id": idSlider,
      "name": name
    };
    let auth = {
      username : process.env.LOGIN_DEV_PANTACOM,
      password : process.env.PASSWORD_DEV_PANTACOM,
    };
    try {
      let response = await axios.post('https://dev.pantacom.fr/gestion-images-devis/upload',dataToSend,{headers,auth,});
      let url_slider = response.data.slider_url;
      return url_slider;
    } catch (error) {
      logger.error("Erreur lors de l'envoi des images à Pantacom:", error);
      throw error;
    }
  }

  // Fonction pour supprimer les images d'un produit de pantacom et de dev.pantacom
  async deleteImagesFromPantacom(reference, referenceVariantEuropean) {
    const headers = {
      'x-auth-token': this.tokenPantacom,
      'Content-Type': 'application/json',
    };
    const dataToSend = {
      reference,
      referenceVariantEuropean,
    };
    const auth = {
      username: process.env.LOGIN_DEV_PANTACOM,
      password: process.env.PASSWORD_DEV_PANTACOM,
    };
    let errors = [];
    try {
      await axios.post('https://pantacom.fr/gestion-images-devis/delete', dataToSend, { headers });
      logger.info("Images supprimées de pantacom.fr");
    } catch (err) {
      logger.error("Erreur suppression sur pantacom.fr :", err.message);
      errors.push('prod');
    }
    try {
      await axios.post('https://dev.pantacom.fr/gestion-images-devis/delete', dataToSend, { headers, auth });
      logger.info("Images supprimées de dev.pantacom.fr");
    } catch (err) {
      logger.error("Erreur suppression sur dev.pantacom.fr :", err.message);
      errors.push('dev');
    }
    if (errors.length > 0) {
      throw new Error(`Échec suppression images sur : ${errors.join(', ')}`);
    }
    return;
  }


  encodeIfNeeded(url) {
    try {
      const decoded = decodeURIComponent(url);
      return decoded === url ? encodeURI(url) : url;
    } catch (e) {
      return encodeURI(url);
    }
  }

  async stringReplaceDoubleSpaceOrMore(str) {
    return str.replace(/\s{2,}/g, ' ');
  }

  async stringReplaceSpace(str) {
    return str.replace(/\s/g, '');
  }

  // Vérification et création des catégories
  async processProductCategories(productData) {
    let selectedCategory = null;
    // Sélection de la catégorie la plus appropriée
    for (let categoryData of productData.categories) {
      let { full_hierarchy_name } = categoryData;
      if (
        full_hierarchy_name.startsWith('ECOLLECTION') ||
        full_hierarchy_name.startsWith('LUXE') ||
        full_hierarchy_name.startsWith('SERVICE')
      ) {
        if (!selectedCategory) {
          selectedCategory = categoryData;
        }
        continue;
      }
      if (
        !selectedCategory ||
        (full_hierarchy_name.startsWith(selectedCategory.full_hierarchy_name) &&
          full_hierarchy_name.length > selectedCategory.full_hierarchy_name.length)
      ) {
        selectedCategory = categoryData;
      }
    }

    if (!selectedCategory) {
      return null;
    }

    let { full_hierarchy_name } = selectedCategory;
    let categoryNames = full_hierarchy_name.split(' > ');
    let categoriesWithParents = categoryNames.map((category, index) => {
      if (index === 0) {
        // La première catégorie a pour parent null
        return [category, null];
      } else {
        // Chaque catégorie suivante a pour parent la catégorie précédente
        return [category, categoryNames[index - 1]];
      }
    });
    let parentCategoryId = null;
    let finalCategoryId = null;

    for (let category of categoriesWithParents) {
      let categoryName = category[0].trim();
      let parentCategoryName = category[1];

      let currentCategories = await this.fetchSellsyCategories();
      let existingCategoryId = null;
      let existingCategoryFound = false;
      // Vérifier si la catégorie existe avec le même parent
      for (let existingCategory of currentCategories) {
        if (existingCategory.name === categoryName && existingCategory.parentName === parentCategoryName) {
          existingCategoryId = existingCategory.id;
          existingCategoryFound = true;
          break;
        }
      }

      // Si la catégorie n'existe pas déjà avec le même parent, la créer
      if (existingCategoryFound === false) {
        try {
          existingCategoryId = await this.createSellsyCategory(categoryName, parentCategoryId);
        } catch (error) {
          logger.error(`Erreur lors de la création de la catégorie ${categoryName} :`, error);
        }
      }
      parentCategoryId = existingCategoryId;
      finalCategoryId = existingCategoryId;
    }

    return finalCategoryId;
  }

  async fetchSellsyCategories() {
    try {
      let response = await this.sendV1Request('Catalogue.getCategories', {});
      if (response) {
        let categories = response;
        let result = [];

        // Fonction récursive pour parcourir la hiérarchie
        let processCategories = (categories, parentName = null) => {
          for (let category of categories) {
            // Ajouter la catégorie actuelle au tableau
            result.push({
              id: category.id,
              name: category.name.trim(),
              parentid: category.parentid,
              parentName: parentName || null, // Nom du parent
            });

            // Si la catégorie a des enfants, les traiter récursivement
            if (category.children && category.children.length > 0) {
              processCategories(category.children, category.name.trim());
            }
          }
        };
        processCategories(categories);
        return result;
      }
      return [];
    } catch (error) {
      logger.error('Erreur lors de la récupération des catégories Sellsy :', error);
      return [];
    }
  }



  // Préparation et envoi des données à Sellsy
  async prepareDataForSellsy(variantData, productData, categoriesForSellsy) {
    // 🔍 DEBUG: Log entrée dans prepareDataForSellsy
    
    
    let reference_fournisseur = variantData.supplier_reference;
    let productName = variantData.name || productData.project.name;
    let referenceVariantEuropean = variantData.internal_reference;
    logger.info(`Préparation données, ref: ${reference_fournisseur}, variant European: ${referenceVariantEuropean}`);
    let productPrice = variantData.variant_prices? variantData.variant_prices.reduce((max, price) => Math.max(max, price.value), 0): 0;
    let minQuantity = variantData.variant_minimum_quantities?.[0]?.value || 1;
    let productWeight = 0;
    if (variantData.net_weight){
      productWeight = variantData.net_weight;
    } else {
      productWeight = variantData.gross_weight || 0;
    }
    let description = variantData.description;
    let dimensions = {};
    let sizes = variantData.variant_sizes || [];
    if(sizes){
      for (let sizeData of sizes) {
        if (sizeData.type === 'width') {
          dimensions.width = parseFloat(sizeData.value)/10;
        } else if (sizeData.type === 'height') {
          dimensions.height = parseFloat(sizeData.value)/10;
        } else if (sizeData.type === 'length') {
          dimensions.length = parseFloat(sizeData.value)/10;
        } else if (sizeData.type === 'depth') {
          dimensions.deepth = parseFloat(sizeData.value)/10;
        }
      }
    }
    let dimensionProductValues = [];
    let dimensionProductLabels = [];
    if (dimensions.length) {
      dimensionProductValues.push(`${dimensions.length}`);
      dimensionProductLabels.push("Lo");
    }
    if (dimensions.width) {
      dimensionProductValues.push(`${dimensions.width}`);
      dimensionProductLabels.push("La");
    }
    if (dimensions.height) {
      dimensionProductValues.push(`${dimensions.height}`);
      dimensionProductLabels.push("H");
    }
    if (dimensions.deepth) {
      dimensionProductValues.push(`${dimensions.deepth}`);
      dimensionProductLabels.push("Prof");
    }
    let productDimensions = dimensionProductValues.length > 0? `${dimensionProductValues.join(' x ')} cm (${dimensionProductLabels.join(' x ')})`: "";

    let dimensionsPackaging = {};
    let packagingSizes = variantData.variant_packaging?.variant_packaging_sizes || [];
    for (const sizeData of packagingSizes) {
      if(sizeData){
        let valueInCm = (parseFloat(sizeData.value) / 10);
        if (sizeData.type === 'width') {
          dimensionsPackaging.width = valueInCm;
        } else if (sizeData.type === 'height') {
          dimensionsPackaging.height = valueInCm;
        } else if (sizeData.type === 'length') {
          dimensionsPackaging.length = valueInCm;
        }
      }
    }
    let dimensionPackagingValues = [];
    let dimensionPackagingLabels = [];
    if (dimensionsPackaging.length) {
      dimensionPackagingValues.push(`${dimensionsPackaging.length}`);
      dimensionPackagingLabels.push("Lo");
    }
    if (dimensionsPackaging.width) {
      dimensionPackagingValues.push(`${dimensionsPackaging.width}`);
      dimensionPackagingLabels.push("La");
    }
    if (dimensionsPackaging.height) {
      dimensionPackagingValues.push(`${dimensionsPackaging.height}`);
      dimensionPackagingLabels.push("H");
    }
    let packagingDimensions = dimensionPackagingValues.length > 0? `${dimensionPackagingValues.join(' x ')} cm (${dimensionPackagingLabels.join(' x ')})`: "";

    let categoryId = await this.processProductCategories(productData);

    let tags = ['API EUROPEAN'];

    if (productData.supplier.name) {
      tags.push(productData.supplier.name);
    }

    if (productData.country_of_origin) {
      tags.push(productData.country_of_origin);
    }

    if(productData.supplier_base_reference){
      tags.push(productData.supplier_base_reference);
    }

    // Convertir le tableau en chaîne séparée par des virgules
    let tagsString = tags.join(',');

    // Préparer les données du produit pour Sellsy
    let productDataForSellsy = {
      name: reference_fournisseur,
      tradename: productName,
      tradenametonote: 'N',
      notes: description,
      tags: tagsString,
      unitAmount: parseFloat(productPrice),
      purchaseAmount: 0,
      unit: 'unité',
      qt: parseInt(minQuantity, 10),
      unitAmountIsTaxesFree: 'Y',
      taxid: 22,
      sellcode: 707100,
      purchasecode: 607100,
      inPos: 'N',
      categoryid: categoryId,
      actif: 'Y',
      useEcoTax: 'N',
      taxrate: 20,
      characteristics: {
        width: dimensions.width   || 0,
        deepth: dimensions.deepth || 0,
        length: dimensions.length || 0,
        height: dimensions.height || 0,
        weight: "0",
        packing: "0",
      },
    };

    //préparation des images pour Sellsy
    let allImages = {
      main_image : variantData.main_variant_image_id,
      images : variantData.variant_images
    };

    let ImagesForSellsy = allImages.images.map(image => {
      // Déterminer la valeur de isDefault (image principale ou non)
      let isDefaultValue = (image.id === allImages.main_image) ? "Y" : "N";
    
      return {
        ...image,
        isDefault: isDefaultValue,
        original_filename: image.original_filename,
        url: image.url
      };
    });

    let customFieldsValues = [];
    let mainCategory = categoriesForSellsy.find(category => category.id === productData.main_category_id);
    let customFieldsData = [
      {
        code: 'created-at-european',
        value: productData.created_at ? Math.floor(new Date(productData.created_at).getTime() / 1000) : null,
      },
      {
        code: 'updated-at-european',
        value: Math.floor(new Date(productData.updated_at).getTime() / 1000),
      },
      {
        code: 'country-of-origin-european',
        value: productData.country_of_origin || null,
      },
      {
        code: 'marquable-european',
        value: productData.has_marking !== undefined ? (productData.has_marking ? 'Y' : 'N') : null,
      },
      {
        code: 'main-category-id-european',
        value: mainCategory ? mainCategory.dataValues.name : null
      },
      {
        code: 'code-douanier-european',
        value: productData.union_customs_code || null,
      },
      {
        code: 'stock-european',
        value: variantData.stock != null ? variantData.stock.toString() : null,
      },
      {
        code: 'delivery-times-value-european',
        value: variantData.variant_delivery_times?.[0]?.value || null,
        unitid: this.sellsyUnits['jours'],
      },
      {
        code: 'marking-additional-information-european',
        value: variantData.marking_additional_information || null,
      },
      {
        code: 'poids-brut-article-european',
        value: variantData.gross_weight/1000 || null,
        unitid: this.sellsyUnits['kg'],
      },
      {
        code: 'poids-net-article-european',
        value: variantData.net_weight/1000 || null,
        unitid: this.sellsyUnits['kg'],
      },
      {
        code: 'european-article-numbering-european',
        value: variantData.internal_reference,
      },
      {
        code: 'mandatory-marking-european',
        value: variantData.mandatory_marking !== undefined ? (variantData.mandatory_marking ? 'Y' : 'N') : null,
      },
      {
        code: 'name-matiere-european',
        value: variantData.attributes && this.extractAttributeValue(variantData.attributes, 'Matières') ? this.extractAttributeValue(variantData.attributes, 'Matières'): null,
      },
      {
        code: 'name-capacite-european',
        value: variantData.attributes && this.extractAttributeValue(variantData.attributes, 'Capacité') ? this.extractAttributeValue(variantData.attributes, 'Capacité'): null,
      },
      {
        code: 'name-tourdetete-european',
        value: variantData.attributes && this.extractAttributeValue(variantData.attributes, 'Tour de tête') ? this.extractAttributeValue(variantData.attributes, 'Tour de tête'): null,
      },
      {
        code: 'name-pointure-european',
        value: variantData.attributes && this.extractAttributeValue(variantData.attributes, 'Pointure') ? this.extractAttributeValue(variantData.attributes, 'Pointure'): null,
      },
      {
        code: 'name-puissance-mah-european',
        value: variantData.attributes && this.extractAttributeValue(variantData.attributes, 'Puissance mah') ? this.extractAttributeValue(variantData.attributes, 'Puissance mah'): null,
      },
      {
        code: 'name-taille-textile-european',
        value: variantData.attributes && this.extractAttributeValue(variantData.attributes, 'Taille textile') ? this.extractAttributeValue(variantData.attributes, 'Taille textile'): null,
      },
      {
        code: 'name-couleurs-european',
        value: variantData.attributes && this.extractAttributeValue(variantData.attributes, 'Couleurs') ? this.extractAttributeValue(variantData.attributes, 'Couleurs'): null,
      },
      {
        code: 'name-taille-papier-european',
        value: variantData.attributes && this.extractAttributeValue(variantData.attributes, 'Taille papier') ? this.extractAttributeValue(variantData.attributes, 'Taille papier'): null,
      },
      {
        code: 'name-grammage-textile-european',
        value: variantData.attributes && this.extractAttributeValue(variantData.attributes, 'Grammage textile') ? this.extractAttributeValue(variantData.attributes, 'Grammage textile'): null,
      },
      {
        code: 'name-grammage-papier-european',
        value: variantData.attributes && this.extractAttributeValue(variantData.attributes, 'Grammage papier') ? this.extractAttributeValue(variantData.attributes, 'Grammage papier'): null,
      },
      {
        code: 'name-contenance-european',
        value: variantData.attributes && this.extractAttributeValue(variantData.attributes, 'Contenance') ? this.extractAttributeValue(variantData.attributes, 'Contenance'): null,
      },
      {
        code: 'name-nombre-de-pages-european',
        value: variantData.attributes && this.extractAttributeValue(variantData.attributes, 'Nombre de pages') ? this.extractAttributeValue(variantData.attributes, 'Nombre de pages'): null,
      },
      {
        code: 'name-marque-european',
        value: productData.brand?.name || null,
      },
      {
        code: 'name-modeles-european',
        value: variantData.attributes && this.extractAttributeValue(variantData.attributes, 'Modèles') ? this.extractAttributeValue(variantData.attributes, 'Modèles'): null,
      },
      {
        code: 'logo-marque-european',
        value: productData.brand?.logo?.url ? this.encodeIfNeeded(productData.brand.logo.url) : null,
      },
      {
        code: 'inner-quantity-european',
        value: variantData.variant_packaging?.inner_quantity || null,
        unitid: this.sellsyUnits['unité'],
      },
      {
        code: 'children-id-european',
        value: variantData.variant_packaging?.children?.[0]?.id || null,
        unitid: this.sellsyUnits['unité'],
      },
      {
        code: 'weight-carton-european',
        value: variantData.variant_packaging?.weight/1000 || null,
        unitid: this.sellsyUnits['kg'],
      },
      {
        code: 'type-colisage-european',
        value: variantData.variant_packaging?.type || null,
      },
      {
        code: 'fournisseur-id-european',
        value: productData.supplier?.name || null,
      },
      {
        code: 'fournisseur-id-profile-european',
        value: productData.supplier?.supplier_profiles?.[0]?.name || null,
      },
      {
        code: 'country-code-fournisseur-european',
        value: productData.supplier?.supplier_profiles?.[0]?.country_code || null,
      },
      {
        code: 'address-fournisseur-european',
        value: (productData.supplier?.supplier_profiles?.[0]?.address_line1 || '') + ' ' + (productData.supplier?.supplier_profiles?.[0]?.address_line2 || ''),
      },
      {
        code: 'locality-fournisseur-european',
        value: productData.supplier?.supplier_profiles?.[0]?.locality || null,
      },
      {
        code: 'postal-code-fournisseur-european',
        value: productData.supplier?.supplier_profiles?.[0]?.postal_code || null,
      },
      {
        code: 'variant-packaging-sizes-lenght',
        value: (dimensionsPackaging.length && dimensionsPackaging.length > 0) ? dimensionsPackaging.length + ' cm' : null,
      },
      {
        code: 'variant-packaging-sizes-width',
        value: (dimensionsPackaging.width && dimensionsPackaging.width > 0) ? dimensionsPackaging.width + ' cm' : null,
      },
      {
        code: 'variant-packaging-sizes-height',
        value: (dimensionsPackaging.height && dimensionsPackaging.height > 0) ? dimensionsPackaging.height + ' cm' : null,
      },
      {
        code: 'dimension-produit-pour-description',
        value: productDimensions || null,
      },
      {
        code: 'dimension-colis-recap',
        value: packagingDimensions || null,
      },
      {
        code: 'internal-reference-european',
        value: productData.internal_reference || null,
      }
    ];
    for (let field of customFieldsData) {
      let cfid = this.sellsyCustomFields[field.code];
      if (cfid && field.value !== null && field.value !== undefined && field.value !== '') {
        let customFieldValue = {
          cfid: cfid,
          value: field.value,
        };
        // Ajouter unitid si nécessaire
        if (field.unitid) {
          customFieldValue.unitid = field.unitid;
        }
        customFieldsValues.push(customFieldValue);
      }
    }

    // Création du produit si inexistant
    let result = await this.getProductsByRefPair(reference_fournisseur, referenceVariantEuropean);
    let productAlreadyExist = await this.doesTheProductExist(reference_fournisseur, referenceVariantEuropean);
    if(productAlreadyExist === false){
      let sellsyProductId = await this.createSellsyProduct(productDataForSellsy);
      logger.info("Le produit " + reference_fournisseur + " / " + referenceVariantEuropean + " n'existe pas, création du produit avec l'ID Sellsy: " + sellsyProductId);
      let slider_url;
      try {
        slider_url = await this.addAllPicturesToGallery(sellsyProductId, ImagesForSellsy, reference_fournisseur, referenceVariantEuropean, productName);
      } catch (error) {
        logger.error("Erreur lors de l'ajout des images à la galerie du produit", error);
      }
      await this.recordCustomFields(sellsyProductId, customFieldsValues, slider_url, reference_fournisseur);
    }
    else{
      // Mise à jour du produit si existant
      const productId = result.items[0].id;
      if (productId) {
        let response = await this.updateSellsyProduct(productId, productDataForSellsy);
        logger.info("Mise a jour du produit avec l'id:" + response);
        await this.sleep(500);
        let slider_url;
        try {
          slider_url = await this.addAllPicturesToGallery(productId, ImagesForSellsy, reference_fournisseur, referenceVariantEuropean, productName);
        } catch (error) {
          logger.error("Erreur lors de l'ajout des images à la galerie du produit", error);
        }
        await this.sleep(500);
        await this.recordCustomFields(productId, customFieldsValues, slider_url);
      } else {
        logger.error(`Le produit avec l'ID ${reference_fournisseur} n'a pas d'ID Sellsy associé.`);
      }
    }
  }

  async fetchArchivedSellsyProductIds() {
    try {
      const nbperpage = 200;
      let pagenum = 1;
      const allIds = [];

      while (true) {
        const params = {
          type: 'item',
          search: {
            actif: 'N'
          },
          pagination: {
            nbperpage,
            pagenum
          },
          orderby: {
            field: 'id',
            order: 'asc'
          },
        };

        const response = await this.sendV1Request('Catalogue.getList', params);
        if (!response) break;

        const infos = response.infos || {};
        const result = response.result || {};

        const productIds = Object.values(result)
          .map(item => String(item.id).trim())
          .filter(Boolean);

        allIds.push(...productIds);

        const nbtotal = parseInt(infos.nbtotal || 0, 10);
        const totalPages = Math.ceil(nbtotal / nbperpage);
        logger?.info?.(`[fetchArchivedSellsyProductIds] page ${pagenum}/${totalPages} - cumul ${allIds.length}/${nbtotal}`);

        if (pagenum >= totalPages || totalPages === 0) break;
        pagenum++;
      }

      return Array.from(new Set(allIds));
    } catch (error) {
      logger.error('Erreur lors de la récupération des produits archivés Sellsy :', error);
      return [];
    }
  }

  async DeleteAllArchivedSellsyProducts() {
    try {
      const archivedIds = await this.fetchArchivedSellsyProductIds();
      logger.info(`Nombre de produits archivés à supprimer : ${archivedIds.length}`);
      for (const productId of archivedIds) {
        try {
          await this.sendV1Request('Catalogue.delete', { type: 'item', id: productId });
          logger.info(`Produit Sellsy supprimé avec succès : ID ${productId}`);
        } catch (error) {
          logger.error(`Erreur lors de la suppression du produit Sellsy ID ${productId} :`, error);
        }
      }
      logger.info('Suppression des produits archivés terminée.');
    } catch (error) {
      logger.error('Erreur lors de la suppression des produits archivés Sellsy :', error);
    }
  }

  extractAttributeValue(attributes, attributeName) {
    let attribute = attributes?.find((attr) => attr.attribute_group.name.toLowerCase() === attributeName.toLowerCase());
    return attribute ? attribute.value : null;
  }

  // Méthode pour initialiser les données nécessaires avant le traitement
  async initializeSellsyData() {
    await this.fetchSellsyCategories();
    await this.fetchSellsyUnits();
    await this.fetchSellsyCurrencies();
    await this.fetchSellsyCustomFields();
  }
}

export default new SellsyService();