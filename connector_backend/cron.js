import EuropeanSourcingService from './services/EuropeanSourcingService.js';
import logger from './logger.js';

const runCronFunction = async () => {
  try {
    logger.info('Début de la récupération et du stockage des données...');
    await EuropeanSourcingService.fetchAndStoreData();
    logger.info('Récupération et stockage des données terminée.');

    logger.info('Début de la suppression des données obsolètes...');
    await EuropeanSourcingService.deleteObsoleteData();
    logger.info('Suppression des données obsolètes terminée.');
    //prochaine exécution après 1 heure (3600000 ms)
    logger.info('Planification de la prochaine exécution de cron-fonction dans 1 heure...');
    setTimeout(runCronFunction, 3600000);
  } catch (error) {
    logger.error('Une erreur est survenue lors de l\'exécution de cron-fonction :', error);
  }
};

export default runCronFunction;