import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  MealPlan,
  NutritionReport,
  Recipe,
  ShoppingList,
} from './entities';
import { HealthController } from './health/health.controller';
import { MealPlansModule } from './meal-plans/meal-plans.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // 백엔드 로컬 .env 우선, 없으면 모노레포 루트 .env 사용
      envFilePath: ['.env', '../../.env'],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'mysql',
        host: config.get<string>('DB_HOST'),
        port: Number(config.get<string>('DB_PORT')),
        username: config.get<string>('DB_USER'),
        password: config.get<string>('DB_PASSWORD'),
        database: config.get<string>('DB_NAME'),
        entities: [MealPlan, Recipe, NutritionReport, ShoppingList],
        synchronize: false, // ★ 항상 false
      }),
    }),
    MealPlansModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
