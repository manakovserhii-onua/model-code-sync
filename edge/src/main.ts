import { createServer } from 'node:http';
import { env } from '@mcs/platform';
import { StaticServer } from './StaticServer.ts';

const server = new StaticServer(env('STATIC_ROOT', '/srv/frontends'));
createServer((req, res) => { void server.handle(req, res); }).listen(Number(env('PORT', '8090')));
