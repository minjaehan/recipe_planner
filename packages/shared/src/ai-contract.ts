// NestJS(EC2) ↔ Lambda 사이의 invoke 계약.
// 단계 2에서 AI 호출을 Lambda로 분리하며 추가. backend·lambdas 양쪽이 공유.
import type {
  ChatMessage,
  Difficulty,
  NutritionReport,
  PlannerInput,
  RecipeDetail,
  ShoppingList,
  WeeklyPlan,
} from './types';

// ===== AI 호출 파라미터 (NestJS·Lambda 공유) =====
export interface RecipeGenParams {
  menuName: string;
  servings: number;
  difficulty: Difficulty;
  excludedIngredients?: string[];
}
export interface ShoppingGenParams {
  planData: WeeklyPlan;
  servings: number;
  excludedIngredients?: string[];
}
export interface ChatGenParams {
  message: string;
  history: ChatMessage[];
  planData: WeeklyPlan | null;
  recipeSummaries: string[];
}

// ===== 텍스트 Lambda (Bedrock, Claude Haiku) 요청/응답 =====
export type TextAiRequest =
  | { action: 'mealPlan'; input: PlannerInput }
  | { action: 'recipe'; params: RecipeGenParams }
  | { action: 'nutrition'; planData: WeeklyPlan }
  | { action: 'shopping'; params: ShoppingGenParams }
  | { action: 'chat'; params: ChatGenParams };

// action 별 결과 타입 매핑
export interface TextAiResultMap {
  mealPlan: WeeklyPlan;
  recipe: RecipeDetail;
  nutrition: NutritionReport;
  shopping: ShoppingList;
  chat: string; // 챗봇 응답 텍스트
}

// ===== 이미지 Lambda (Gemini) 요청/응답 =====
export interface ImageAiRequest {
  recipe: RecipeDetail;
}
export interface ImageAiResponse {
  image: string; // base64 data URL
}
