// Runs the server alone for `npm start`, tests and browser checks.
import os from 'node:os';
import path from 'node:path';
import { start } from '../src/root.js';

const port = Number(process.env.PORT) || 4327;
const flowsDir = process.env.FLOWS_DIR || path.join(os.homedir(), 'Documents', 'Flow Builder');
const { url } = await start({ port, flowsDir });
console.log(`Flow Builder at ${url}`);
