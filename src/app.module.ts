import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RedisModule } from './redis/redis.module';
import { LIST_OF_MODULES } from './modules/module-names';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    RedisModule.forRoot({ isGlobal: true }),
    ...LIST_OF_MODULES,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
