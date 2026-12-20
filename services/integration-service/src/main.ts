import { serve, createPgDb, env } from '@mcs/platform';
import { IntegrationRepository } from './IntegrationRepository.ts';
import { ContingentImporter } from './ContingentImporter.ts';
import { ScheduleExporter } from './ScheduleExporter.ts';
import { IntegrationController } from './IntegrationController.ts';

const repo = new IntegrationRepository(createPgDb(env('DATABASE_URL')));
const controller = new IntegrationController(new ContingentImporter(repo), new ScheduleExporter(repo));
serve(controller.routes(), Number(env('PORT', '8085')));
