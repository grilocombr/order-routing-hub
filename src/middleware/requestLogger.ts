import { Request, Response, NextFunction } from 'express';
import logger from '../utils/logger';

/**
 * Middleware que loga todas as requests HTTP recebidas.
 */
export function requestLoggerMiddleware(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  const correlationId = req.headers['x-correlation-id'] as string;

  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info('HTTP Request', {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      correlationId,
    });
  });

  next();
}
