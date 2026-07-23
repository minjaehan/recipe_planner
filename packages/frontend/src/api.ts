import type {
  ChatMessage,
  DayOfWeek,
  MealTime,
  NutritionReport,
  PlannerInput,
  RecipeDetail,
  ShoppingList,
  WeeklyPlan,
} from '@recipe-planner/shared';

// meal_plan 행 (백엔드 응답). planData 는 생성 후 채워짐.
export interface MealPlanResponse extends PlannerInput {
  id: string;
  createdAt: string;
  planData: WeeklyPlan | null;
}

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = `요청 실패 (HTTP ${res.status})`;
    try {
      const body = await res.json();
      if (Array.isArray(body.message)) msg = body.message.join('\n');
      else if (body.message) msg = body.message;
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export function createMealPlan(input: PlannerInput): Promise<MealPlanResponse> {
  return fetch('/api/meal-plans', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  }).then((r) => handle<MealPlanResponse>(r));
}

export function getLatestMealPlan(): Promise<MealPlanResponse> {
  return fetch('/api/meal-plans/latest').then((r) =>
    handle<MealPlanResponse>(r),
  );
}

// recipe 행 (백엔드 응답). recipeData 가 실제 상세 레시피.
export interface RecipeResponse {
  id: string;
  mealPlanId: string;
  dayOfWeek: DayOfWeek;
  mealTime: MealTime;
  recipeData: RecipeDetail;
  createdAt: string;
}

export function getRecipe(
  mealPlanId: string,
  day: DayOfWeek,
  mealTime: MealTime,
): Promise<RecipeResponse> {
  return fetch(`/api/meal-plans/${mealPlanId}/recipes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ day, mealTime }),
  }).then((r) => handle<RecipeResponse>(r));
}

export function generateRecipeImage(
  mealPlanId: string,
  recipeId: string,
): Promise<{ image: string }> {
  return fetch(`/api/meal-plans/${mealPlanId}/recipes/${recipeId}/image`, {
    method: 'POST',
  }).then((r) => handle<{ image: string }>(r));
}

export interface NutritionResponse {
  id: string;
  mealPlanId: string;
  reportData: NutritionReport;
  createdAt: string;
}

export function getNutrition(mealPlanId: string): Promise<NutritionResponse> {
  return fetch(`/api/meal-plans/${mealPlanId}/nutrition`, {
    method: 'POST',
  }).then((r) => handle<NutritionResponse>(r));
}

export interface ShoppingResponse {
  id: string;
  mealPlanId: string;
  listData: ShoppingList;
  createdAt: string;
}

export function getShoppingList(
  mealPlanId: string,
): Promise<ShoppingResponse> {
  return fetch(`/api/meal-plans/${mealPlanId}/shopping-list`, {
    method: 'POST',
  }).then((r) => handle<ShoppingResponse>(r));
}

export function sendChat(
  mealPlanId: string,
  message: string,
  history: ChatMessage[],
): Promise<{ reply: string }> {
  return fetch(`/api/meal-plans/${mealPlanId}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, history }),
  }).then((r) => handle<{ reply: string }>(r));
}
