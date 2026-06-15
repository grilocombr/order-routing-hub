import { v4 as uuidv4 } from 'uuid';
import db from '../models/database';
import { config } from '../config';
import { Order, CreateOrderRequest, RoutingAttempt, OrderStatus } from '../models/types';
import { partnerService } from './partnerService';
import { callPartnerApi } from './mockPartnerApi';
import logger from '../utils/logger';

export class RoutingService {
  /**
   * Cria um novo pedido e inicia o processo de roteamento assíncrono.
   */
  createOrder(request: CreateOrderRequest): Order {
    const orderId = uuidv4();
    const correlationId = uuidv4();

    const order: Order = {
      id: orderId,
      items: request.items,
      address: request.address,
      region: request.region,
      priority: request.priority || 'normal',
      status: 'pending',
      assignedPartnerId: null,
      correlationId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    db.prepare(`
      INSERT INTO orders (id, items, address, region, priority, status, assigned_partner_id, correlation_id, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      order.id,
      JSON.stringify(order.items),
      order.address,
      order.region,
      order.priority,
      order.status,
      order.assignedPartnerId,
      order.correlationId,
      order.createdAt,
      order.updatedAt
    );

    logger.info('Order created', { orderId, correlationId, region: order.region, priority: order.priority });

    // Inicia roteamento assíncrono
    this.routeOrder(order).catch(err => {
      logger.error('Unhandled error in routing', { orderId, correlationId, error: err.message });
    });

    return order;
  }

  /**
   * Executa o roteamento do pedido:
   * 1. Busca parceiros elegíveis pela região
   * 2. Tenta notificar cada parceiro com retries
   * 3. Se todos falharem, tenta parceiros alternativos
   * 4. Se tudo falhar, marca como 'reprocessamento'
   */
  async routeOrder(order: Order): Promise<void> {
    const correlationId = order.correlationId;

    this.updateOrderStatus(order.id, 'routing');
    logger.info('Starting order routing', { orderId: order.id, correlationId });

    // Busca parceiros da mesma região
    const eligiblePartners = partnerService.findEligiblePartners(order.region);

    if (eligiblePartners.length === 0) {
      logger.warn('No eligible partners found for region', { orderId: order.id, correlationId, region: order.region });
      
      // Tenta parceiros de outras regiões
      const alternativePartners = partnerService.findAlternativePartners([]);
      if (alternativePartners.length === 0) {
        this.updateOrderStatus(order.id, 'reprocessing');
        logger.error('No partners available at all, marking for reprocessing', { orderId: order.id, correlationId });
        return;
      }

      const success = await this.tryPartners(order, alternativePartners);
      if (!success) {
        this.updateOrderStatus(order.id, 'reprocessing');
      }
      return;
    }

    // Tenta parceiros da região
    const success = await this.tryPartners(order, eligiblePartners);
    
    if (!success) {
      // Fallback: tenta parceiros de outras regiões
      const triedIds = eligiblePartners.map(p => p.id);
      const alternativePartners = partnerService.findAlternativePartners(triedIds);
      
      if (alternativePartners.length > 0) {
        logger.info('Trying alternative partners from other regions', { orderId: order.id, correlationId });
        const altSuccess = await this.tryPartners(order, alternativePartners);
        if (!altSuccess) {
          this.updateOrderStatus(order.id, 'reprocessing');
          logger.warn('All partners failed, marking for reprocessing', { orderId: order.id, correlationId });
        }
      } else {
        this.updateOrderStatus(order.id, 'reprocessing');
        logger.warn('No alternative partners available, marking for reprocessing', { orderId: order.id, correlationId });
      }
    }
  }

  /**
   * Tenta rotear para uma lista de parceiros, com retries para cada um.
   * NOTA: Usa intervalo fixo entre retries (não exponencial).
   */
  private async tryPartners(order: Order, partners: any[]): Promise<boolean> {
    const correlationId = order.correlationId;

    for (const partner of partners) {
      const success = await this.tryPartnerWithRetries(order, partner);
      if (success) {
        return true;
      }
    }

    return false;
  }

  /**
   * Tenta notificar um parceiro específico com retries.
   * ERRO INTENCIONAL: Usa delay fixo em vez de backoff exponencial crescente.
   */
  private async tryPartnerWithRetries(order: Order, partner: any): Promise<boolean> {
    const maxAttempts = config.retry.maxAttempts;
    const delayMs = config.retry.delayMs;
    const correlationId = order.correlationId;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        logger.info('Attempting to notify partner', {
          orderId: order.id,
          correlationId,
          partnerId: partner.id,
          attempt,
          maxAttempts,
        });

        const response = await callPartnerApi(partner.id, order.id, correlationId);

        if (response.success) {
          // Sucesso!
          this.recordAttempt(order.id, partner.id, attempt, 'success', null);
          this.assignPartner(order.id, partner.id);
          partnerService.incrementUsage(partner.id);
          
          logger.info('Order successfully routed to partner', {
            orderId: order.id,
            correlationId,
            partnerId: partner.id,
            attempt,
          });
          
          return true;
        } else {
          // Resposta malformada
          this.recordAttempt(order.id, partner.id, attempt, 'malformed', 'Malformed response from partner API');
          logger.warn('Malformed response from partner', {
            orderId: order.id,
            correlationId,
            partnerId: partner.id,
            attempt,
          });
        }
      } catch (error: any) {
        const errorType = error.message.includes('TIMEOUT') ? 'timeout' : 'error';
        this.recordAttempt(order.id, partner.id, attempt, errorType, error.message);
        
        logger.error('Partner API call failed', {
          orderId: order.id,
          // ERRO INTENCIONAL: correlationId omitido neste log específico
          partnerId: partner.id,
          attempt,
          errorType,
          errorMessage: error.message,
        });
      }

      // Aguarda antes de tentar novamente (intervalo FIXO — deveria ser exponencial)
      if (attempt < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }

    return false;
  }

  /**
   * Registra uma tentativa de roteamento no banco.
   */
  private recordAttempt(
    orderId: string,
    partnerId: string,
    attemptNumber: number,
    result: string,
    errorMessage: string | null
  ): void {
    db.prepare(`
      INSERT INTO routing_attempts (order_id, partner_id, attempt_number, result, error_message, timestamp)
      VALUES (?, ?, ?, ?, ?, datetime('now'))
    `).run(orderId, partnerId, attemptNumber, result, errorMessage);
  }

  /**
   * Atribui um parceiro ao pedido.
   */
  private assignPartner(orderId: string, partnerId: string): void {
    db.prepare(`
      UPDATE orders 
      SET assigned_partner_id = ?, status = 'routed', updated_at = datetime('now')
      WHERE id = ?
    `).run(partnerId, orderId);
  }

  /**
   * Atualiza o status de um pedido.
   */
  private updateOrderStatus(orderId: string, status: OrderStatus): void {
    db.prepare(`
      UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?
    `).run(status, orderId);
  }

  /**
   * Busca um pedido pelo ID com detalhes completos.
   */
  getOrderById(orderId: string): any | null {
    const order = db.prepare(`
      SELECT id, items, address, region, priority, status, 
        assigned_partner_id as assignedPartnerId, correlation_id as correlationId,
        created_at as createdAt, updated_at as updatedAt
      FROM orders WHERE id = ?
    `).get(orderId) as any;

    if (!order) return null;

    order.items = JSON.parse(order.items);

    // Busca parceiro atribuído
    let assignedPartner = null;
    if (order.assignedPartnerId) {
      const partner = partnerService.findById(order.assignedPartnerId);
      if (partner) {
        assignedPartner = { id: partner.id, name: partner.name };
      }
    }

    // Busca histórico de tentativas
    const attempts = db.prepare(`
      SELECT id, order_id as orderId, partner_id as partnerId, 
        attempt_number as attemptNumber, result, error_message as errorMessage, timestamp
      FROM routing_attempts WHERE order_id = ?
      ORDER BY timestamp ASC
    `).all(orderId) as RoutingAttempt[];

    return {
      id: order.id,
      items: order.items,
      address: order.address,
      region: order.region,
      priority: order.priority,
      status: order.status,
      assignedPartner,
      correlationId: order.correlationId,
      attempts,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    };
  }

  /**
   * Lista pedidos com filtros opcionais (substitui GraphQL — DIVERGÊNCIA INTENCIONAL).
   */
  listOrders(filters: { status?: string; partnerId?: string }): any[] {
    let query = `
      SELECT id, items, address, region, priority, status, 
        assigned_partner_id as assignedPartnerId, correlation_id as correlationId,
        created_at as createdAt, updated_at as updatedAt
      FROM orders WHERE 1=1
    `;
    const params: any[] = [];

    if (filters.status) {
      query += ' AND status = ?';
      params.push(filters.status);
    }

    if (filters.partnerId) {
      query += ' AND assigned_partner_id = ?';
      params.push(filters.partnerId);
    }

    query += ' ORDER BY created_at DESC';

    const orders = db.prepare(query).all(...params) as any[];

    return orders.map(order => {
      let assignedPartner = null;
      if (order.assignedPartnerId) {
        const partner = partnerService.findById(order.assignedPartnerId);
        if (partner) {
          assignedPartner = { id: partner.id, name: partner.name };
        }
      }

      return {
        id: order.id,
        status: order.status,
        assignedPartner,
        createdAt: order.createdAt,
      };
    });
  }
}

export const routingService = new RoutingService();
