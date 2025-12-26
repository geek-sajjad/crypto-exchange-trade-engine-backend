import { Module } from '@nestjs/common';
import { LIST_OF_MODULES } from './modules/module-names';

@Module({
  imports: [...LIST_OF_MODULES],
  controllers: [],
  providers: [],
})
export class AppModule {}
