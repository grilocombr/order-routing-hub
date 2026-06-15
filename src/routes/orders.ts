import { Router, Request, Response } from 'express';
import { routingService } from '../services/routingService';
import { CreateOrderRequest } from '../models/types';
import logger from '../utils/logger';

const router = Router();

/**
 * POST /orders
 * Cria um novo pedido e inicia o roteamento.
 * CA01: Retorna confirmação com ID do pedido e status inicial 'pendente'.
 */
router.post('/', (req: Request, res: Response) => {
  try {
    const { items, address, region, priority } = req.body as CreateOrderRequest;

    // Validação básica
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Items are required and must be a non-empty array' });
    }

    if (!address || typeof address !== 'string') {
      return res.status(400).json({ error: 'Address is required' });
    }

    if (!region || typeof region !== 'string') {
      return res.status(400).json({ error: 'Region is required' });
    }

    const validRegions = ['sudeste', 'sul', 'nordeste', 'centro-oeste', 'norte'];
    if (!validRegions.includes(region)) {
      return res.status(400).json({ 
        error: `Invalid region. Must be one of: ${validRegions.join(', ')}` 
      });
    }

    const validPriorities = ['low', 'normal', 'high', 'urgent'];
    if (priority && !validPriorities.includes(priority)) {
      return res.status(400).json({ 
        error: `Invalid priority. Must be one of: ${validPriorities.join(', ')}` 
      });
    }

    const order = routingService.createOrder({ items, address, region, priority });

    logger.info('Order creation endpoint called', { orderId: order.id, correlationId: order.correlationId });

    return res.status(201).json({
      id: order.id,
      status: order.status,
      correlationId: order.correlationId,
      message: 'Order created successfully. Routing in progress.',
    });
  } catch (error: any) {
    logger.error('Error creating order', { error: error.message });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /orders/:id
 * Retorna detalhes completos de um pedido.
 * CA04: Retorna status atual, parceiro atribuído, histórico de tentativas.
 */
router.get('/:id', (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const order = routingService.getOrderById(id);

    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    return res.json(order);
  } catch (error: any) {
    logger.error('Error fetching order', { error: error.message, orderId: req.params.id });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /orders
 * Lista pedidos com filtros opcionais por status e/ou parceiro.
 * DIVERGÊNCIA INTENCIONAL: Usa REST com query params em vez de GraphQL (CA05).
 * Retorna: ID do pedido, status, parceiro atribuído e data de criação.
 */
router.get('/', (req: Request, res: Response) => {
  try {
    const { status, partnerId } = req.query;

    const orders = routingService.listOrders({
      status: status as string | undefined,
      partnerId: partnerId as string | undefined,
    });

    return res.json({
      total: orders.length,
      orders,
    });
  } catch (error: any) {
    logger.error('Error listing orders', { error: error.message });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
