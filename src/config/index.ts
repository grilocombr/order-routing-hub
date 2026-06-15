import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  dbPath: process.env.DB_PATH || './data/orders.db',
  partnerApiBaseUrl: process.env.PARTNER_API_BASE_URL || 'http://localhost:3000/mock/partner',
  retry: {
    maxAttempts: parseInt(process.env.RETRY_MAX_ATTEMPTS || '3', 10),
    delayMs: parseInt(process.env.RETRY_DELAY_MS || '1000', 10),
  },
  mock: {
    failureMode: process.env.MOCK_FAILURE_MODE || 'random',
    failureRate: parseFloat(process.env.MOCK_FAILURE_RATE || '0.5'),
  },
};
