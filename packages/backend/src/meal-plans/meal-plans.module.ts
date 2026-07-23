import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  MealPlan,
  NutritionReport,
  Recipe,
  ShoppingList,
} from '../entities';
import { AiModule } from '../ai/ai.module';
import { MealPlansController } from './meal-plans.controller';
import { MealPlansService } from './meal-plans.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MealPlan,
      Recipe,
      NutritionReport,
      ShoppingList,
    ]),
    AiModule,
  ],
  controllers: [MealPlansController],
  providers: [MealPlansService],
})
export class MealPlansModule {}
