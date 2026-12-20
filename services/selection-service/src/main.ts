import { serve, createPgDb, env } from '@mcs/platform';
import { SelectionRepository } from './SelectionRepository.ts';
import { CatalogClient } from './CatalogClient.ts';
import { NotificationClient } from './NotificationClient.ts';
import { CreditNormChecker } from './CreditNormChecker.ts';
import { ResultsCalculator } from './ResultsCalculator.ts';
import { SelectionService } from './SelectionService.ts';
import { StatisticsService } from './StatisticsService.ts';
import { SelectionController } from './SelectionController.ts';

const repo = new SelectionRepository(createPgDb(env('DATABASE_URL')));
const catalogs = new CatalogClient();
const selection = new SelectionService(repo, catalogs, new NotificationClient(), new CreditNormChecker(), new ResultsCalculator());
const controller = new SelectionController(selection, new StatisticsService(repo, catalogs));
serve(controller.routes(), Number(env('PORT', '8082')));
