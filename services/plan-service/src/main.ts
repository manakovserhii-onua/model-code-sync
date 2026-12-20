import { serve, createPgDb, env } from '@mcs/platform';
import { PlanRepository } from './PlanRepository.ts';
import { SelectionClient } from './SelectionClient.ts';
import { PlanService } from './PlanService.ts';
import { PlanController } from './PlanController.ts';

const service = new PlanService(new PlanRepository(createPgDb(env('DATABASE_URL'))), new SelectionClient());
serve(new PlanController(service).routes(), Number(env('PORT', '8083')));
