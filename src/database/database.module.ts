import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { configPostgres } from '../config/database/postgres.config';

/**
 * Database Module
 * Configures TypeORM with PostgreSQL
 */
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) =>
        configPostgres(configService),
    }),
  ],
})
export class DatabaseModule {}
