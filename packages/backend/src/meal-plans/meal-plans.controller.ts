import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { MealPlansService } from './meal-plans.service';
import { CreateMealPlanDto } from './dto/create-meal-plan.dto';
import { CreateRecipeDto } from './dto/create-recipe.dto';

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

  /** ③ 상세 레시피 (캐시 조회 → 없으면 생성) */
  @Post(':id/recipes')
  getOrCreateRecipe(
    @Param('id') id: string,
    @Body() dto: CreateRecipeDto,
  ) {
    return this.mealPlansService.getOrCreateRecipe(id, dto);
  }
}
