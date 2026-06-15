import { Router, Request, Response } from 'express';
import { config } from '../config';
import logger from '../utils/logger';

const router = Router();

/**
 * POST /mock/partner/:partnerId/notify
 * Endpoint mock que simula a API externa do parceiro.
 * Comportamento de falha configurável via variáveis de ambiente.
 */
router.post('/:partnerId/notify', (req: Request, res: Response) => {
  const { partnerId } = req.params;
  const failureMode = config.mock.failureMode;
  const failureRate = config.mock.failureRate;

  let shouldFail = false;

  if (failureMode === 'random') {
    shouldFail = Math.random() < failureRate;
  } else if (failureMode !== 'success') {
    shouldFail = true;
  }

  if (shouldFail) {
    switch (failureMode === 'random' ? ['timeout', 'error', 'malformed'][Math.floor(Math.random() * 3)] : failureMode) {
      case 'timeout':
        // Simula timeout — não responde
        setTimeout(() => {
          res.status(504).json({ error: 'Gateway Timeout' });
        }, 10000);
        return;
      case 'error':
        return res.status(500).json({ error: 'Internal Server Error' });
      case 'malformed':
        return res.status(200).send('not a valid json{{{');
      default:
        return res.status(500).json({ error: 'Unknown error' });
    }
  }

  // Sucesso
  return res.status(200).json({
    success: true,
    message: 'Order accepted for fulfillment',
    trackingCode: `TRK-${partnerId}-${Date.now()}`,
  });
});

export default router;
