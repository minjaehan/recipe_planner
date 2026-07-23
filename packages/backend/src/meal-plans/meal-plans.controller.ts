import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { MealPlansService } from './meal-plans.service';
import { CreateMealPlanDto } from './dto/create-meal-plan.dto';
import { CreateRecipeDto } from './dto/create-recipe.dto';
import { ChatDto } from './dto/chat.dto';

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

  /** ④ 요리 이미지 (저장 안 함, 매번 재생성) */
  @Post(':id/recipes/:recipeId/image')
  generateRecipeImage(
    @Param('id') id: string,
    @Param('recipeId') recipeId: string,
  ) {
    return this.mealPlansService.generateRecipeImage(id, recipeId);
  }

  /** ⑤ 영양 분석 (1:1, 있으면 반환 없으면 생성) */
  @Post(':id/nutrition')
  getOrCreateNutrition(@Param('id') id: string) {
    return this.mealPlansService.getOrCreateNutrition(id);
  }

  /** ⑥ 장보기 리스트 (1:1, 있으면 반환 없으면 생성) */
  @Post(':id/shopping-list')
  getOrCreateShoppingList(@Param('id') id: string) {
    return this.mealPlansService.getOrCreateShoppingList(id);
  }

  /** ⑦ 챗봇 */
  @Post(':id/chat')
  chat(@Param('id') id: string, @Body() dto: ChatDto) {
    return this.mealPlansService.chat(id, dto);
  }
}
