export enum OrderStatus {
  OPEN = 'OPEN',
  PARTIALLY_FILLED = 'PARTIALLY_FILLED',
  FILLED = 'FILLED',
  CANCELLED = 'CANCELLED',
  REJECTED = 'REJECTED',
}

export enum OrderSide {
  BUY = 'BUY',
  SELL = 'SELL',
}

export enum OrderType {
  LIMIT = 'LIMIT',
  MARKET = 'MARKET',
}

export enum StreamName {
  ORDERS = 'orders',
  TRADES = 'trades',
  NOTIFICATIONS = 'notifications',
}

export enum EventType {
  ORDER_CREATED = 'ORDER_CREATED',
  ORDER_CANCELLED = 'ORDER_CANCELLED',
  ORDER_FILLED = 'ORDER_FILLED',
  ORDER_PARTIALLY_FILLED = 'ORDER_PARTIALLY_FILLED',
  TRADE_EXECUTED = 'TRADE_EXECUTED',
  NOTIFICATION_SENT = 'NOTIFICATION_SENT',
}

