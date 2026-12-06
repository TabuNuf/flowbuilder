// Runs the server alone for `npm start`, tests and browser checks.
import { start, defaultFlowsDir } from '../src/root.js';

const port = Number(process.env.PORT) || 4327;
const flowsDir = defaultFlowsDir();
const { url } = await start({ port, flowsDir });
console.log(`Flow Builder at ${url}`);
