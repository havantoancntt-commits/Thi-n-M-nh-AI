/**
 * Source entry point bundled into `api/index.js` for Vercel Serverless Functions.
 * Keeps all internal server/src imports inlined into one strict-ESM bundle so
 * Node.js never hits ERR_MODULE_NOT_FOUND on extensionless TypeScript imports.
 */

import { createApiApp } from '../server/createApp';

const app = createApiApp();

export default app;
