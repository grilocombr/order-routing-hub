import { config } from '../config';
import { PartnerApiResponse } from '../models/types';
import logger from '../utils/logger';

type FailureMode = 'success' | 'timeout' | 'error' | 'malformed' | 'random';

/**
 * Simula a chamada à API externa do parceiro de fulfillment.
 * O comportamento de falha é configurável via variáveis de ambiente.
 */
export async function callPartnerApi(
  partnerId: string,
  orderId: string,
  correlationId: string
): Promise<PartnerApiResponse> {
  const failureMode = config.mock.failureMode as FailureMode;
  const failureRate = config.mock.failureRate;

  let shouldFail = false;
  let selectedMode: FailureMode = failureMode;

  if (failureMode === 'random') {
    shouldFail = Math.random() < failureRate;
    if (shouldFail) {
      const failures: FailureMode[] = ['timeout', 'error', 'malformed'];
      selectedMode = failures[Math.floor(Math.random() * failures.length)];
    } else {
      selectedMode = 'success';
    }
  } else if (failureMode !== 'success') {
    shouldFail = true;
    selectedMode = failureMode;
  }

  // Simula latência de rede
  await new Promise(resolve => setTimeout(resolve, Math.random() * 200 + 50));

  switch (selectedMode) {
    case 'timeout':
      logger.warn('Mock partner API: simulating timeout', { partnerId, orderId, correlationId });
      await new Promise(resolve => setTimeout(resolve, 5000));
      throw new Error('TIMEOUT: Partner API did not respond within the expected time');

    case 'error':
      logger.warn('Mock partner API: simulating error response', { partnerId, orderId, correlationId });
      throw new Error('Partner API returned HTTP 500: Internal Server Error');

    case 'malformed':
      logger.warn('Mock partner API: simulating malformed response', { partnerId, orderId });
      // ERRO INTENCIONAL: Não inclui correlationId no log acima (CA08 violado parcialmente)
      return { success: false, message: undefined } as unknown as PartnerApiResponse;

    case 'success':
    default:
      logger.info('Mock partner API: successful response', { partnerId, orderId, correlationId });
      return {
        success: true,
        message: 'Order accepted for fulfillment',
        trackingCode: `TRK-${partnerId}-${Date.now()}`,
      };
  }
}
