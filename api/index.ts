/**
 * Vercel Serverless Function entry point for all /api/* routes.
 * Reuses the shared Express app created in server/createApp.ts.
 */

import { createApiApp } from '../server/createApp';

const app = createApiApp();

export default app;
