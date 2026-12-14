import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { HttpError } from '../errors';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: 'Datos no válidos', details: err.issues });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  // Violación de UNIQUE en PostgreSQL
  if (typeof err === 'object' && err && (err as { code?: string }).code === '23505') {
    return res.status(409).json({ error: 'El registro ya existe' });
  }
  console.error(err);
  return res.status(500).json({ error: 'Error interno del servidor' });
}
