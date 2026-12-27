import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { seedDatabase } from './seed.js';
import { apiRouter } from './routes.js';
import { handleMcpRequest } from './mcp.js';
import { orderSimulator } from './simulator.js';

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  // Commerce REST API + Eval Token + Streaming Genie Chat
  app.use('/api', apiRouter);

  // Remote MCP Server (Streamable HTTP) with per-user Bearer auth
  app.all('/mcp', (req, res) => {
    void handleMcpRequest(req, res);
  });

  // Serve built React SPA when present
  const clientDist = path.join(config.rootDir, 'dist', 'client');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/mcp')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  return app;
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path.resolve(fileURLToPath(import.meta.url)).toLowerCase();

if (isMain || process.env.TWIGGY_AUTOSTART === '1') {
  const seeded = seedDatabase();
  orderSimulator.resumeActiveOrders();
  const app = createApp();
  app.listen(config.port, '0.0.0.0', () => {
    console.log(`Twiggy Commerce + MCP + Genie server running at http://localhost:${config.port}`);
    console.log(`Seeded ${seeded.restaurants} restaurants & ${seeded.dishes} dishes.`);
    console.log(`MCP Streamable HTTP endpoint: http://localhost:${config.port}/mcp`);
    console.log(`Demo login: demo@twiggy.app / twiggy2026`);
  });
}
