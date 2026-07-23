import { Type } from '@google/genai';

// shared/types.ts 의 WeeklyPlan(= DayPlan[]) 과 1:1 대응하는 Gemini responseSchema.
// responseMimeType: 'application/json' 과 함께 쓰면 구조화 JSON 출력을 강제한다.

const MEAL_SLOT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING, description: '메뉴 이름' },
    calories: { type: Type.INTEGER, description: '1인분 기준 예상 칼로리(kcal)' },
    cookTimeMin: { type: Type.INTEGER, description: '예상 조리 시간(분)' },
  },
  required: ['name', 'calories', 'cookTimeMin'],
  propertyOrdering: ['name', 'calories', 'cookTimeMin'],
};

export const WEEKLY_PLAN_SCHEMA = {
  type: Type.ARRAY,
  minItems: '7',
  maxItems: '7',
  items: {
    type: Type.OBJECT,
    properties: {
      day: {
        type: Type.STRING,
        enum: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
        description: '요일',
      },
      breakfast: MEAL_SLOT_SCHEMA,
      lunch: MEAL_SLOT_SCHEMA,
      dinner: MEAL_SLOT_SCHEMA,
    },
    required: ['day', 'breakfast', 'lunch', 'dinner'],
    propertyOrdering: ['day', 'breakfast', 'lunch', 'dinner'],
  },
};

// shared/types.ts 의 RecipeDetail 과 1:1 대응.
export const RECIPE_DETAIL_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    menuName: { type: Type.STRING, description: '메뉴 이름' },
    servings: { type: Type.INTEGER, description: '이 레시피가 기준으로 하는 인원 수' },
    ingredients: {
      type: Type.ARRAY,
      description: '인원수가 반영된 재료 목록',
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          amount: { type: Type.NUMBER, description: '수량 (인원수 반영)' },
          unit: { type: Type.STRING, description: 'g, ml, 개, 큰술, 작은술 등' },
        },
        required: ['name', 'amount', 'unit'],
        propertyOrdering: ['name', 'amount', 'unit'],
      },
    },
    steps: {
      type: Type.ARRAY,
      description: '단계별 조리법',
      items: {
        type: Type.OBJECT,
        properties: {
          order: { type: Type.INTEGER, description: '1부터 시작하는 단계 번호' },
          instruction: { type: Type.STRING, description: '해당 단계 설명' },
        },
        required: ['order', 'instruction'],
        propertyOrdering: ['order', 'instruction'],
      },
    },
    tips: {
      type: Type.ARRAY,
      description: '조리 팁 (0개 이상)',
      items: { type: Type.STRING },
    },
    cookTimeMin: { type: Type.INTEGER, description: '예상 조리 시간(분)' },
  },
  required: ['menuName', 'servings', 'ingredients', 'steps', 'tips', 'cookTimeMin'],
  propertyOrdering: [
    'menuName',
    'servings',
    'ingredients',
    'steps',
    'tips',
    'cookTimeMin',
  ],
};
