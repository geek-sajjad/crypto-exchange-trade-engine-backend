import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { configRedis } from 'src/config/database/redis.config';

@Injectable()
export class RedisClientFactory {
  constructor(private configService: ConfigService) {}
  createRedisClient() {
    return configRedis(this.configService);
  }
}
