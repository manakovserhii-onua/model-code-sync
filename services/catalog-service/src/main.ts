import { serve, createPgDb, env } from '@mcs/platform';
import { CatalogRepository } from './CatalogRepository.ts';
import { CatalogService } from './CatalogService.ts';
import { CatalogController } from './CatalogController.ts';

const db = createPgDb(env('DATABASE_URL'));
const controller = new CatalogController(new CatalogService(new CatalogRepository(db)));
serve(controller.routes(), Number(env('PORT', '8081')));
