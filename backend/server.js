import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './src/config/env.js';
import { getStorageMode, initDatabase } from './src/db/database.js';
import { isEmailConfigured } from './src/services/emailService.js';
import authRoutes from './src/routes/auth.js';
import documentRoutes from './src/routes/documents.js';
import checklistRoutes from './src/routes/checklists.js';
import reminderRoutes from './src/routes/reminders.js';
import tripRoutes from './src/routes/trips.js';
import queryRoutes from './src/routes/queries.js';
import adminRoutes from './src/routes/admin.js';
import scheduleRoutes from './src/routes/schedules.js';

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(
    cors({
      origin: env.isProduction ? [env.frontendUrl, /\.vercel\.app$/] : true,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', async (_req, res, next) => {
    try {
      await initDatabase();
      res.json({
        status: 'ok',
        service: 'visaguard-api',
        storageMode: getStorageMode(),
        emailConfigured: isEmailConfigured(),
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/checklists', checklistRoutes);
  app.use('/api/reminders', reminderRoutes);
  app.use('/api/trips', tripRoutes);
  app.use('/api/queries', queryRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/schedules', scheduleRoutes);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use((err, _req, res, _next) => {
    console.error('[API Error]', err);
    res.status(err.status || 500).json({
      error: env.isProduction ? 'Internal server error' : err.message || 'Internal server error',
    });
  });

  return app;
}

const app = createApp();

// Start HTTP listener when executed directly (local dev / Node server)
if (!process.env.VERCEL && process.env.NODE_ENV !== 'test') {
  initDatabase()
    .then(() => {
      app.listen(env.port, () => {
        console.log(`VisaGuard API listening on http://localhost:${env.port} (${getStorageMode()})`);
      });
    })
    .catch((err) => {
      console.error('Failed to initialize database:', err);
      process.exit(1);
    });
}

export default app;
