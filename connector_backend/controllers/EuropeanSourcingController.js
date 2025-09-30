import EuropeanSourcingService from "../services/EuropeanSourcingService.js";

class EuropeanSourcingController {
  static async fetchData(req, res) {
    try {
      await EuropeanSourcingService.fetchAndStoreData();
      res.status(200).send('Données récupérées et stockées avec succès.');
    } catch (error) {
      console.error('Erreur lors de la récupération des données :', error);
      res.status(500).send('Erreur lors de la récupération des données.');
    }
  }
}

export default EuropeanSourcingController;