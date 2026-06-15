import db from '../models/database';
import { Partner } from '../models/types';
import logger from '../utils/logger';

export class PartnerService {
  /**
   * Busca parceiros elegíveis para um pedido com base na região e capacidade disponível.
   * Critérios de roteamento:
   * 1. Região atendida pelo parceiro deve corresponder à região do pedido
   * 2. Parceiro deve ter capacidade disponível (current_daily_usage < max_daily_capacity)
   * 3. Parceiro deve estar ativo
   */
  findEligiblePartners(region: string): Partner[] {
    const partners = db.prepare(`
      SELECT 
        id, name, region, max_daily_capacity as maxDailyCapacity, 
        current_daily_usage as currentDailyUsage, status,
        created_at as createdAt, updated_at as updatedAt
      FROM partners 
      WHERE region = ? 
        AND status = 'active' 
        AND current_daily_usage < max_daily_capacity
      ORDER BY (max_daily_capacity - current_daily_usage) DESC
    `).all(region) as Partner[];

    return partners;
  }

  /**
   * Busca todos os parceiros ativos de qualquer região (fallback).
   */
  findAlternativePartners(excludeIds: string[]): Partner[] {
    const placeholders = excludeIds.map(() => '?').join(',');
    const query = excludeIds.length > 0
      ? `SELECT id, name, region, max_daily_capacity as maxDailyCapacity, 
         current_daily_usage as currentDailyUsage, status,
         created_at as createdAt, updated_at as updatedAt
         FROM partners 
         WHERE status = 'active' 
           AND current_daily_usage < max_daily_capacity
           AND id NOT IN (${placeholders})
         ORDER BY (max_daily_capacity - current_daily_usage) DESC`
      : `SELECT id, name, region, max_daily_capacity as maxDailyCapacity, 
         current_daily_usage as currentDailyUsage, status,
         created_at as createdAt, updated_at as updatedAt
         FROM partners 
         WHERE status = 'active' 
           AND current_daily_usage < max_daily_capacity
         ORDER BY (max_daily_capacity - current_daily_usage) DESC`;

    return db.prepare(query).all(...excludeIds) as Partner[];
  }

  /**
   * Incrementa o uso diário de um parceiro.
   */
  incrementUsage(partnerId: string): void {
    db.prepare(`
      UPDATE partners 
      SET current_daily_usage = current_daily_usage + 1, 
          updated_at = datetime('now')
      WHERE id = ?
    `).run(partnerId);
  }

  /**
   * Busca um parceiro pelo ID.
   */
  findById(partnerId: string): Partner | undefined {
    return db.prepare(`
      SELECT id, name, region, max_daily_capacity as maxDailyCapacity, 
        current_daily_usage as currentDailyUsage, status,
        created_at as createdAt, updated_at as updatedAt
      FROM partners WHERE id = ?
    `).get(partnerId) as Partner | undefined;
  }

  /**
   * Lista todos os parceiros.
   */
  findAll(): Partner[] {
    return db.prepare(`
      SELECT id, name, region, max_daily_capacity as maxDailyCapacity, 
        current_daily_usage as currentDailyUsage, status,
        created_at as createdAt, updated_at as updatedAt
      FROM partners
    `).all() as Partner[];
  }
}

export const partnerService = new PartnerService();
