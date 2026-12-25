import express from 'express';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.get('/api/health', (_request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({status: 'ok', backend: 'node-express', contractVersion: '1'});
  });
  app.use('/api', (_request, response) => {
    response.status(404).json({error: {code: 'not_found', message: 'Unknown API endpoint.'}});
  });
  return app;
}
