import { Body, Controller, Get, Post } from '@nestjs/common';
import { MealPlansService } from './meal-plans.service';
import { CreateMealPlanDto } from './dto/create-meal-plan.dto';

@Controller('meal-plans')
export class MealPlansController {
  constructor(private readonly mealPlansService: MealPlansService) {}

  /** ①② 입력 + 식단 생성 */
  @Post()
  create(@Body() dto: CreateMealPlanDto) {
    return this.mealPlansService.create(dto);
  }

  /** 최신 식단 조회 */
  @Get('latest')
  findLatest() {
    return this.mealPlansService.findLatest();
  }
}
