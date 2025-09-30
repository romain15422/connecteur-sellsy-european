#!/usr/bin/env node

/**
 * Module dependencies.
 */

import app from '../app.js';
import debug from 'debug';
import { createServer } from 'http';
import sequelize from '../config/database.js';
import runCronFunction from '../cron.js';

import SellsyAuthService from '../services/SellsyAuthService.js';

const logger = debug('connector-backend:server');

/**
 * Get port from environment and store in Express.
 */

const port = normalizePort(process.env.PORT || '3000');
app.set('port', port);

/**
 * Create HTTP server.
 */

const server = createServer(app);

/**
 * Écouter sur le port fourni, sur toutes les interfaces réseau après l'initialisation de la base de données.
 */

const initializeDatabaseAndStartServer = async () => {
  try {
    if (process.env.DB_SYNC === 'true') {
      await sequelize.sync();
      console.log('La base de données a été synchronisée avec succès.');
    } else {
      console.log('La synchronisation de la base de données a été ignorée.');
    }

    // Démarrage du serveur HTTP
    server.listen(port);
    server.on('error', onError);
    server.on('listening', onListening);
    
    runCronFunction();
  } catch (error) {
    console.error('Impossible de synchroniser la base de données :', error);
    process.exit(1);
  }
};

initializeDatabaseAndStartServer();

/**
 * Normalize a port into a number, string, or false.
 */

function normalizePort(val) {
  const port = parseInt(val, 10);

  if (isNaN(port)) {
    // named pipe
    return val;
  }

  if (port >= 0) {
    // port number
    return port;
  }

  return false;
}

/**
 * Event listener for HTTP server "error" event.
 */

function onError(error) {
  if (error.syscall !== 'listen') {
    throw error;
  }

  const bind = typeof port === 'string' ? 'Pipe ' + port : 'Port ' + port;

  // handle specific listen errors with friendly messages
  switch (error.code) {
    case 'EACCES':
      console.error(bind + ' requires elevated privileges');
      process.exit(1);
      break;
    case 'EADDRINUSE':
      console.error(bind + ' is already in use');
      process.exit(1);
      break;
    default:
      throw error;
  }
}

/**
 * Event listener for HTTP server "listening" event.
 */

function onListening() {
  const addr = server.address();
  const bind = typeof addr === 'string' ? 'pipe ' + addr : 'port ' + addr.port;
  logger('Listening on ' + bind);
}

/**
 * initialisation de l'authentification avec Sellsy
 */
(async () => {
  try {
    await SellsyAuthService.getValidAccessToken();
    console.log('Authentification réussie avec le Client Credentials Flow.');
    // Vous pouvez maintenant démarrer votre application ou continuer l'initialisation
  } catch (error) {
    console.error('Erreur lors de l\'authentification:', error);
    process.exit(1);
  }
})();