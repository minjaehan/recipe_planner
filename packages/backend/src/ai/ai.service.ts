import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  ChatGenParams,
  NutritionReport,
  PlannerInput,
  RecipeDetail,
  RecipeGenParams,
  ShoppingGenParams,
  ShoppingList,
  WeeklyPlan,
} from '@recipe-planner/shared';
import { LambdaInvoker } from './lambda-invoker.service';

/**
 * AI 호출 전담 서비스.
 *
 * 단계 1: 여기서 Gemini 를 직접 호출했다.
 * 단계 2: "시그니처는 그대로", 내부만 텍스트 AI Lambda invoke 로 교체.
 * → 컨트롤러·DB 코드는 안 바뀐다.
 */
@Injectable()
export class AiService {
  constructor(
    private readonly invoker: LambdaInvoker,
    private readonly config: ConfigService,
  ) {}

  private textFn(): string {
    return (
      this.config.get<string>('LAMBDA_TEXT_FN') ?? 'recipe-planner-text-ai'
    );
  }

  generateMealPlan(input: PlannerInput): Promise<WeeklyPlan> {
    return this.invoker.invoke<WeeklyPlan>(this.textFn(), {
      action: 'mealPlan',
      input,
    });
  }

  generateRecipe(params: RecipeGenParams): Promise<RecipeDetail> {
    return this.invoker.invoke<RecipeDetail>(this.textFn(), {
      action: 'recipe',
      params,
    });
  }

  generateNutritionReport(planData: WeeklyPlan): Promise<NutritionReport> {
    return this.invoker.invoke<NutritionReport>(this.textFn(), {
      action: 'nutrition',
      planData,
    });
  }

  generateShoppingList(params: ShoppingGenParams): Promise<ShoppingList> {
    return this.invoker.invoke<ShoppingList>(this.textFn(), {
      action: 'shopping',
      params,
    });
  }

  chat(params: ChatGenParams): Promise<string> {
    return this.invoker.invoke<string>(this.textFn(), {
      action: 'chat',
      params,
    });
  }
}
