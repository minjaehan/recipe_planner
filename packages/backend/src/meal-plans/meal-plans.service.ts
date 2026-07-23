import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { DayOfWeek, MealSlot, MealTime } from '@recipe-planner/shared';
import {
  MealPlan,
  NutritionReport,
  Recipe,
  ShoppingList,
} from '../entities';
import { AiService } from '../ai/ai.service';
import { ImageAiService } from '../ai/image-ai.service';
import { CreateMealPlanDto } from './dto/create-meal-plan.dto';
import { CreateRecipeDto } from './dto/create-recipe.dto';
import { ChatDto } from './dto/chat.dto';

@Injectable()
export class MealPlansService {
  constructor(
    @InjectRepository(MealPlan)
    private readonly mealPlanRepo: Repository<MealPlan>,
    @InjectRepository(Recipe)
    private readonly recipeRepo: Repository<Recipe>,
    @InjectRepository(NutritionReport)
    private readonly nutritionRepo: Repository<NutritionReport>,
    @InjectRepository(ShoppingList)
    private readonly shoppingRepo: Repository<ShoppingList>,
    private readonly aiService: AiService,
    private readonly imageAiService: ImageAiService,
  ) {}

  /**
   * ①② 입력 + 식단 생성.
   * meal_plan 행 생성 → 식단 AI 호출 → plan_data 채워 저장 → 반환.
   */
  async create(dto: CreateMealPlanDto): Promise<MealPlan> {
    // 1) 입력값으로 meal_plan 선(先) 생성 (plan_data 는 아직 null)
    const mealPlan = this.mealPlanRepo.create({
      preferredIngredients: dto.preferredIngredients,
      excludedIngredients: dto.excludedIngredients ?? null,
      servings: dto.servings,
      difficulty: dto.difficulty,
      preferredCuisine: dto.preferredCuisine ?? null,
      planData: null,
    });
    const saved = await this.mealPlanRepo.save(mealPlan);

    // 2) AI 로 주간 식단 생성
    const planData = await this.aiService.generateMealPlan({
      preferredIngredients: dto.preferredIngredients,
      excludedIngredients: dto.excludedIngredients,
      servings: dto.servings,
      difficulty: dto.difficulty,
      preferredCuisine: dto.preferredCuisine,
    });

    // 3) plan_data 저장
    saved.planData = planData;
    return this.mealPlanRepo.save(saved);
  }

  /** 최신 식단 조회 (인증 없음 → created_at DESC LIMIT 1) */
  async findLatest(): Promise<MealPlan> {
    const latest = await this.mealPlanRepo.findOne({
      where: {},
      order: { createdAt: 'DESC', id: 'DESC' },
    });
    if (!latest) {
      throw new NotFoundException('생성된 식단이 없습니다.');
    }
    return latest;
  }

  /**
   * ③ 상세 레시피.
   * 캐시(UNIQUE meal_plan_id+day+meal_time) 조회 → 없으면 AI 생성 후 저장.
   */
  async getOrCreateRecipe(
    mealPlanId: string,
    dto: CreateRecipeDto,
  ): Promise<Recipe> {
    const mealPlan = await this.mealPlanRepo.findOne({
      where: { id: mealPlanId },
    });
    if (!mealPlan) {
      throw new NotFoundException('식단을 찾을 수 없습니다.');
    }

    // 1) 캐시 조회
    const cached = await this.recipeRepo.findOne({
      where: {
        mealPlanId,
        dayOfWeek: dto.day,
        mealTime: dto.mealTime,
      },
    });
    if (cached) {
      return cached;
    }

    // 2) plan_data 에서 해당 슬롯의 메뉴명 확인
    const menuName = this.resolveMenuName(mealPlan, dto.day, dto.mealTime);

    // 3) AI 로 상세 레시피 생성
    const recipeData = await this.aiService.generateRecipe({
      menuName,
      servings: mealPlan.servings,
      difficulty: mealPlan.difficulty,
      excludedIngredients: mealPlan.excludedIngredients ?? undefined,
    });

    // 4) 저장 (동시요청으로 UNIQUE 충돌 시 기존 캐시 반환)
    try {
      const recipe = this.recipeRepo.create({
        mealPlanId,
        dayOfWeek: dto.day,
        mealTime: dto.mealTime,
        recipeData,
      });
      return await this.recipeRepo.save(recipe);
    } catch (err) {
      const existing = await this.recipeRepo.findOne({
        where: { mealPlanId, dayOfWeek: dto.day, mealTime: dto.mealTime },
      });
      if (existing) return existing;
      throw err;
    }
  }

  /** plan_data(WeeklyPlan)에서 요일·끼니에 해당하는 메뉴명을 찾는다. */
  private resolveMenuName(
    mealPlan: MealPlan,
    day: DayOfWeek,
    mealTime: MealTime,
  ): string {
    if (!mealPlan.planData) {
      throw new NotFoundException('아직 주간 식단이 생성되지 않았습니다.');
    }
    const dayPlan = mealPlan.planData.find((d) => d.day === day);
    if (!dayPlan) {
      throw new NotFoundException(`식단에 ${day} 요일이 없습니다.`);
    }
    const slotKey = { BREAKFAST: 'breakfast', LUNCH: 'lunch', DINNER: 'dinner' }[
      mealTime
    ] as 'breakfast' | 'lunch' | 'dinner';
    const slot: MealSlot = dayPlan[slotKey];
    return slot.name;
  }

  /** ⑤ 영양 분석 (1:1, 있으면 반환 없으면 생성·저장) */
  async getOrCreateNutrition(mealPlanId: string): Promise<NutritionReport> {
    const mealPlan = await this.requirePlanWithData(mealPlanId);

    const existing = await this.nutritionRepo.findOne({
      where: { mealPlanId },
    });
    if (existing) return existing;

    const reportData = await this.aiService.generateNutritionReport(
      mealPlan.planData!,
    );
    try {
      const report = this.nutritionRepo.create({ mealPlanId, reportData });
      return await this.nutritionRepo.save(report);
    } catch (err) {
      const again = await this.nutritionRepo.findOne({ where: { mealPlanId } });
      if (again) return again;
      throw err;
    }
  }

  /** ⑥ 장보기 리스트 (1:1, 있으면 반환 없으면 생성·저장) */
  async getOrCreateShoppingList(mealPlanId: string): Promise<ShoppingList> {
    const mealPlan = await this.requirePlanWithData(mealPlanId);

    const existing = await this.shoppingRepo.findOne({ where: { mealPlanId } });
    if (existing) return existing;

    const listData = await this.aiService.generateShoppingList({
      planData: mealPlan.planData!,
      servings: mealPlan.servings,
      excludedIngredients: mealPlan.excludedIngredients ?? undefined,
    });
    try {
      const list = this.shoppingRepo.create({ mealPlanId, listData });
      return await this.shoppingRepo.save(list);
    } catch (err) {
      const again = await this.shoppingRepo.findOne({ where: { mealPlanId } });
      if (again) return again;
      throw err;
    }
  }

  /**
   * ④ 요리 이미지 — 상세 레시피 기반으로 Bedrock 이미지 생성.
   * 저장하지 않고 매번 재생성, base64 data URL 반환.
   */
  async generateRecipeImage(
    mealPlanId: string,
    recipeId: string,
  ): Promise<{ image: string }> {
    const recipe = await this.recipeRepo.findOne({
      where: { id: recipeId, mealPlanId },
    });
    if (!recipe) {
      throw new NotFoundException('레시피를 찾을 수 없습니다.');
    }
    const image = await this.imageAiService.generateDishImage(
      recipe.recipeData,
    );
    return { image };
  }

  /** ⑦ 챗봇 — 현재 식단표 + 생성된 레시피를 컨텍스트로 응답 */
  async chat(mealPlanId: string, dto: ChatDto): Promise<{ reply: string }> {
    const mealPlan = await this.mealPlanRepo.findOne({
      where: { id: mealPlanId },
    });
    if (!mealPlan) {
      throw new NotFoundException('식단을 찾을 수 없습니다.');
    }

    // 이 식단으로 생성된 상세 레시피들을 요약 컨텍스트로
    const recipes = await this.recipeRepo.find({ where: { mealPlanId } });
    const recipeSummaries = recipes.map((r) => {
      const d = r.recipeData;
      const ing = d.ingredients.map((i) => i.name).join(', ');
      return `- ${d.menuName} (${d.servings}인분, ${d.cookTimeMin}분): 재료 ${ing}`;
    });

    const reply = await this.aiService.chat({
      message: dto.message,
      history: dto.history,
      planData: mealPlan.planData,
      recipeSummaries,
    });
    return { reply };
  }

  /** meal_plan 존재 + plan_data 생성 완료를 보장 */
  private async requirePlanWithData(mealPlanId: string): Promise<MealPlan> {
    const mealPlan = await this.mealPlanRepo.findOne({
      where: { id: mealPlanId },
    });
    if (!mealPlan) {
      throw new NotFoundException('식단을 찾을 수 없습니다.');
    }
    if (!mealPlan.planData) {
      throw new NotFoundException('아직 주간 식단이 생성되지 않았습니다.');
    }
    return mealPlan;
  }
}
