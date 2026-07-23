import type { TextAiRequest } from '@recipe-planner/shared';
import {
  chat,
  generateMealPlan,
  generateNutritionReport,
  generateRecipe,
  generateShoppingList,
} from './text-ai';

/**
 * 텍스트 AI Lambda 핸들러 (Gemini).
 * NestJS 가 AWS SDK 로 RequestResponse invoke → event 는 TextAiRequest.
 * 핸들러는 얇게 유지: action 분기만 하고 실제 로직은 text-ai.ts 의 함수들.
 */
export async function handler(event: TextAiRequest): Promise<unknown> {
  switch (event.action) {
    case 'mealPlan':
      return generateMealPlan(event.input);
    case 'recipe':
      return generateRecipe(event.params);
    case 'nutrition':
      return generateNutritionReport(event.planData);
    case 'shopping':
      return generateShoppingList(event.params);
    case 'chat':
      return chat(event.params);
    default: {
      const _exhaustive: never = event;
      throw new Error(
        `알 수 없는 action: ${JSON.stringify(_exhaustive)}`,
      );
    }
  }
}
