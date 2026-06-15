export interface OrderItem {
  name: string;
  quantity: number;
  sku?: string;
}

export interface CreateOrderRequest {
  items: OrderItem[];
  address: string;
  region: string;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
}

export interface Order {
  id: string;
  items: OrderItem[];
  address: string;
  region: string;
  priority: string;
  status: OrderStatus;
  assignedPartnerId: string | null;
  correlationId: string;
  createdAt: string;
  updatedAt: string;
}

export type OrderStatus = 'pending' | 'routing' | 'routed' | 'failed' | 'reprocessing';

export interface Partner {
  id: string;
  name: string;
  region: string;
  maxDailyCapacity: number;
  currentDailyUsage: number;
  status: 'active' | 'inactive';
  createdAt: string;
  updatedAt: string;
}

export interface RoutingAttempt {
  id: number;
  orderId: string;
  partnerId: string;
  attemptNumber: number;
  result: 'success' | 'timeout' | 'error' | 'malformed';
  errorMessage: string | null;
  timestamp: string;
}

export interface PartnerApiResponse {
  success: boolean;
  message?: string;
  trackingCode?: string;
}

export interface OrderDetailResponse {
  id: string;
  items: OrderItem[];
  address: string;
  region: string;
  priority: string;
  status: OrderStatus;
  assignedPartner: {
    id: string;
    name: string;
  } | null;
  correlationId: string;
  attempts: RoutingAttempt[];
  createdAt: string;
  updatedAt: string;
}
