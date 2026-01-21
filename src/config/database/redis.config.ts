import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export const configRedis = (configService: ConfigService): Redis => {
  const redisHost = configService.get<string>('REDIS_HOST', 'localhost');
  const redisPort = configService.get<number>('REDIS_PORT', 6379);
  const redisPassword = configService.get<string>('REDIS_PASSWORD', '');
  const redisDb = configService.get<number>('REDIS_DB', 0);

  console.log('new redis object');
  return new Redis({
    host: redisHost,
    port: redisPort,
    password: redisPassword || undefined,
    db: redisDb,
    retryStrategy: (times: number) => {
      const delay = Math.min(times * 50, 2000);
      return delay;
    },
    maxRetriesPerRequest: 3,
  });
};
