import { OrderModule } from './order/order.module';
import { MatchingEngineModule } from './matching-engine/matching-engine.module';
// import { ReconcilationModule } from './reconciliation/reconcilation.module';
// import { EventConsumerModule } from './event-consumer/event-consumer.module';

/**
 * Centralized list of application modules
 * Add new modules here to include them in the application
 */
export const LIST_OF_MODULES = [
  OrderModule,
  MatchingEngineModule,
  // ReconcilationModule,
  // EventConsumerModule,
];
