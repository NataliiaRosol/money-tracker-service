import { Router } from 'express';
import { getRatesController } from './rates.controller.js';

export const ratesRouter = Router();

ratesRouter.get('/', getRatesController);
