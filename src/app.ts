import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { Db } from './db';
import { authenticate } from './middleware/auth';
import { errorHandler } from './middleware/error';
import { authRouter } from './routes/auth';
import { patientsRouter } from './routes/patients';
import { doctorsRouter } from './routes/doctors';
import { appointmentsRouter } from './routes/appointments';

export function createApp(db: Db) {
  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json());

  app.get('/health', async (_req, res) => {
    await db.query('SELECT 1');
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRouter(db));
  app.use('/api/patients', authenticate, patientsRouter(db));
  app.use('/api/doctors', authenticate, doctorsRouter(db));
  app.use('/api/appointments', authenticate, appointmentsRouter(db));

  app.use((_req, res) => {
    res.status(404).json({ error: 'Ruta no encontrada' });
  });
  app.use(errorHandler);
  return app;
}
