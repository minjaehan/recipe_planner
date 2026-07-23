import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MealPlan } from '../entities';
import { AiService } from '../ai/ai.service';
import { CreateMealPlanDto } from './dto/create-meal-plan.dto';

@Injectable()
export class MealPlansService {
  constructor(
    @InjectRepository(MealPlan)
    private readonly mealPlanRepo: Repository<MealPlan>,
    private readonly aiService: AiService,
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
}
