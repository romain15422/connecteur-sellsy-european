import axios from 'axios';
import { config } from 'dotenv';
import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import logger from '../logger.js';

config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class SellsyAuthService {
  constructor() {
    this.clientId = process.env.SELLSY_CLIENT_ID;
    this.clientSecret = process.env.SELLSY_CLIENT_SECRET;
    this.scopes = process.env.SELLSY_SCOPES;
    this.tokenUrl = 'https://login.sellsy.com/oauth2/access-tokens';
    this.accessToken = null;
    this.expiresAt = null;
    this.tokensFilePath = path.resolve(__dirname, '../tokens/tokens.json');

    this.loadTokens();
  }

  //obtenir un access token
  async fetchAccessTokenWithClientCredentials() {
    const data = {
      grant_type: 'client_credentials',
      client_id: this.clientId,
      client_secret: this.clientSecret,
      scope: this.scopes,
    };

    try {
      const response = await axios.post(this.tokenUrl, data);
      this.setTokens(response.data);
    } catch (error) {
      logger.error('Erreur lors de la récupération du token:', error.response?.data || error.message);
      throw error;
    }
  }

  //stocker les tokens et calculer la date d'expiration
  setTokens(tokenData) {
    this.accessToken = tokenData.access_token;
    this.expiresAt = Date.now() + tokenData.expires_in * 1000;
    this.saveTokens();
  }

  //charger les tokens depuis le fichier
  loadTokens() {
    try {
      if (fs.existsSync(this.tokensFilePath)) {
        const data = fs.readFileSync(this.tokensFilePath, 'utf8');
        const tokens = JSON.parse(data);
        this.accessToken = tokens.accessToken;
        this.expiresAt = tokens.expiresAt;
      } else {
        logger.info('Aucun token stocké, démarrage sans tokens.');
      }
    } catch (error) {
      logger.error('Erreur lors du chargement des tokens:', error.message);
    }
  }

  //enregistrer les tokens dans le fichier
  saveTokens() {
    try {
      const tokens = {
        accessToken: this.accessToken,
        expiresAt: this.expiresAt,
      };
      const dir = path.dirname(this.tokensFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.tokensFilePath, JSON.stringify(tokens));
    } catch (error) {
      logger.error('Erreur lors de l\'enregistrement des tokens:', error.message);
    }
  }

  // Vérifier si l'access token est expiré
  isAccessTokenExpired() {
    return !this.expiresAt || Date.now() >= this.expiresAt;
  }

  // Obtenir l'access token valide (et le rafraîchir si nécessaire)
  async getValidAccessToken() {
    if (!this.accessToken || this.isAccessTokenExpired()) {
      await this.fetchAccessTokenWithClientCredentials();
    }
    return this.accessToken;
  }
}

export default new SellsyAuthService();
