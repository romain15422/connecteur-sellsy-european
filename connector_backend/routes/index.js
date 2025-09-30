import express from 'express';
import EuropeanSourcingController from '../controllers/EuropeanSourcingController.js';

const router = express.Router();

router.get('/fetch-data', EuropeanSourcingController.fetchData);

export default router;