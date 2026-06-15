import { Router, Request, Response } from 'express';
import { partnerService } from '../services/partnerService';
import logger from '../utils/logger';

const router = Router();

/**
 * GET /partners
 * Lista todos os parceiros cadastrados.
 */
router.get('/', (req: Request, res: Response) => {
  try {
    const partners = partnerService.findAll();
    return res.json({ total: partners.length, partners });
  } catch (error: any) {
    logger.error('Error listing partners', { error: error.message });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /partners/:id
 * Retorna detalhes de um parceiro específico.
 */
router.get('/:id', (req: Request, res: Response) => {
  try {
    const partner = partnerService.findById(req.params.id);
    if (!partner) {
      return res.status(404).json({ error: 'Partner not found' });
    }
    return res.json(partner);
  } catch (error: any) {
    logger.error('Error fetching partner', { error: error.message });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
