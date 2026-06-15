import express from 'express';
import cors from 'cors';
import { config } from './config';
import { initializeDatabase } from './models/database';
import { correlationIdMiddleware } from './middleware/correlationId';
import { requestLoggerMiddleware } from './middleware/requestLogger';
import ordersRouter from './routes/orders';
import partnersRouter from './routes/partners';
import mockPartnerRouter from './routes/mockPartner';
import logger from './utils/logger';

const app = express();

// Middlewares globais
app.use(cors());
app.use(express.json());
app.use(correlationIdMiddleware);
app.use(requestLoggerMiddleware);

// Rotas
app.use('/orders', ordersRouter);
app.use('/partners', partnersRouter);
app.use('/mock/partner', mockPartnerRouter);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Inicialização
function start(): void {
  try {
    initializeDatabase();
    
    app.listen(config.port, () => {
      logger.info('Server started', {
        port: config.port,
        environment: process.env.NODE_ENV || 'development',
        mockFailureMode: config.mock.failureMode,
        mockFailureRate: config.mock.failureRate,
      });
      console.log(`\n🚀 Order Routing Hub running at http://localhost:${config.port}`);
      console.log(`📋 API Endpoints:`);
      console.log(`   POST /orders          - Create a new order`);
      console.log(`   GET  /orders/:id      - Get order details`);
      console.log(`   GET  /orders          - List orders (filter by ?status=&partnerId=)`);
      console.log(`   GET  /partners        - List all partners`);
      console.log(`   GET  /partners/:id    - Get partner details`);
      console.log(`   GET  /health          - Health check\n`);
    });
  } catch (error: any) {
    logger.error('Failed to start server', { error: error.message });
    process.exit(1);
  }
}

start();

export default app;
