import Database, { Database as DatabaseType } from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { config } from '../config';
import logger from '../utils/logger';

const dbDir = path.dirname(config.dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db: DatabaseType = new Database(config.dbPath);

// Habilitar WAL mode para melhor performance
db.pragma('journal_mode = WAL');

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS partners (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      region TEXT NOT NULL,
      max_daily_capacity INTEGER NOT NULL,
      current_daily_usage INTEGER DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      items TEXT NOT NULL,
      address TEXT NOT NULL,
      region TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'normal',
      status TEXT NOT NULL DEFAULT 'pending',
      assigned_partner_id TEXT,
      correlation_id TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (assigned_partner_id) REFERENCES partners(id)
    );

    CREATE TABLE IF NOT EXISTS routing_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT NOT NULL,
      partner_id TEXT NOT NULL,
      attempt_number INTEGER NOT NULL,
      result TEXT NOT NULL,
      error_message TEXT,
      timestamp TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (order_id) REFERENCES orders(id),
      FOREIGN KEY (partner_id) REFERENCES partners(id)
    );
  `);

  // Seed de parceiros se a tabela estiver vazia
  const count = db.prepare('SELECT COUNT(*) as count FROM partners').get() as { count: number };
  if (count.count === 0) {
    seedPartners();
  }

  logger.info('Database initialized successfully');
}

function seedPartners(): void {
  const partners = [
    { id: 'partner-sp-01', name: 'Fulfillment SP Centro', region: 'sudeste', maxDailyCapacity: 100 },
    { id: 'partner-sp-02', name: 'Fulfillment SP Zona Leste', region: 'sudeste', maxDailyCapacity: 80 },
    { id: 'partner-rj-01', name: 'Fulfillment RJ', region: 'sudeste', maxDailyCapacity: 60 },
    { id: 'partner-mg-01', name: 'Fulfillment MG', region: 'sudeste', maxDailyCapacity: 50 },
    { id: 'partner-pr-01', name: 'Fulfillment PR', region: 'sul', maxDailyCapacity: 70 },
    { id: 'partner-rs-01', name: 'Fulfillment RS', region: 'sul', maxDailyCapacity: 55 },
    { id: 'partner-ba-01', name: 'Fulfillment BA', region: 'nordeste', maxDailyCapacity: 45 },
    { id: 'partner-pe-01', name: 'Fulfillment PE', region: 'nordeste', maxDailyCapacity: 40 },
    { id: 'partner-go-01', name: 'Fulfillment GO', region: 'centro-oeste', maxDailyCapacity: 35 },
    { id: 'partner-am-01', name: 'Fulfillment AM', region: 'norte', maxDailyCapacity: 30 },
  ];

  const stmt = db.prepare(
    'INSERT INTO partners (id, name, region, max_daily_capacity, status) VALUES (?, ?, ?, ?, ?)'
  );

  for (const partner of partners) {
    stmt.run(partner.id, partner.name, partner.region, partner.maxDailyCapacity, 'active');
  }

  logger.info('Partners seeded successfully', { count: partners.length });
}

export default db;
