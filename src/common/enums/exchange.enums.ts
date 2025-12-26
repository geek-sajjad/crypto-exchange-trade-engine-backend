export enum OrderStatus {
  OPEN = 'open',
  PARTIALLY_FILLED = 'partially_filled',
  FILLED = 'filled',
  CANCELLED = 'canceled',
  REJECTED = 'rejected',
}

export enum OrderSide {
  BUY = 'buy',
  SELL = 'sell',
}

export enum OrderType {
  LIMIT = 'limit',
  MARKET = 'market',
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

