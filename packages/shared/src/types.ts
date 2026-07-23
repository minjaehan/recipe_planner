// ===== 공통 =====
export type DayOfWeek = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';
export type MealTime = 'BREAKFAST' | 'LUNCH' | 'DINNER';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';

// ===== 입력값 =====
export interface PlannerInput {
  preferredIngredients: string[]; // 선호 식재료 (필수)
  excludedIngredients?: string[]; // 제외 식재료 (선택)
  servings: number; // 1~8
  difficulty: Difficulty; // 난이도 (필수)
  preferredCuisine?: string[]; // 선호 음식 종류 (선택)
}

// ===== ② 주간 식단표 → meal_plan.plan_data =====
export interface MealSlot {
  name: string;
  calories: number; // kcal
  cookTimeMin: number; // 분
}
export interface DayPlan {
  day: DayOfWeek;
  breakfast: MealSlot;
  lunch: MealSlot;
  dinner: MealSlot;
}
export type WeeklyPlan = DayPlan[]; // 정확히 7개

// ===== ③ 상세 레시피 → recipe.recipe_data =====
export interface Ingredient {
  name: string;
  amount: number; // servings가 이미 반영된 수량
  unit: string; // g, ml, 개, 큰술 등
}
export interface RecipeStep {
  order: number;
  instruction: string;
}
export interface RecipeDetail {
  menuName: string;
  servings: number;
  ingredients: Ingredient[];
  steps: RecipeStep[];
  tips: string[];
  cookTimeMin: number;
}

// ===== ⑤ 영양 분석 → nutrition_report.report_data =====
export interface Micronutrient {
  name: string; // 예: "비타민 C"
  adequacyPct: number; // 권장량 대비 충족도(%)
}
export interface NutritionReport {
  avgDailyCalories: number;
  macroRatio: { carbsPct: number; proteinPct: number; fatPct: number };
  micronutrients: Micronutrient[];
  strengths: string[];
  improvements: string[];
  advice: string;
}

// ===== ⑥ 장보기 리스트 → shopping_list.list_data =====
export type ShoppingCategory =
  | 'MEAT'
  | 'VEGETABLE'
  | 'DAIRY'
  | 'GRAIN'
  | 'SEASONING'
  | 'ETC';
export interface ShoppingItem {
  name: string;
  totalAmount: number; // 여러 레시피 합산 수량 (AI가 합산)
  unit: string;
}
export interface ShoppingList {
  categories: { category: ShoppingCategory; items: ShoppingItem[] }[];
}

// ===== ⑦ 챗봇 =====
export interface ChatMessage {
  role: 'user' | 'model';
  content: string;
}
export interface ChatRequest {
  message: string;
  history: ChatMessage[];
}
export interface ChatResponse {
  reply: string;
}
