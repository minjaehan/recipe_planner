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

// shared/types.ts 의 NutritionReport 과 1:1 대응.
export const NUTRITION_REPORT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    avgDailyCalories: {
      type: Type.INTEGER,
      description: '1인 기준 일평균 섭취 칼로리(kcal)',
    },
    macroRatio: {
      type: Type.OBJECT,
      description: '탄수화물·단백질·지방 비율(합계 100)',
      properties: {
        carbsPct: { type: Type.INTEGER },
        proteinPct: { type: Type.INTEGER },
        fatPct: { type: Type.INTEGER },
      },
      required: ['carbsPct', 'proteinPct', 'fatPct'],
      propertyOrdering: ['carbsPct', 'proteinPct', 'fatPct'],
    },
    micronutrients: {
      type: Type.ARRAY,
      description: '주요 비타민·미네랄 충족도 (4~8개)',
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: '예: 비타민 C, 칼슘' },
          adequacyPct: {
            type: Type.INTEGER,
            description: '권장량 대비 충족도(%)',
          },
        },
        required: ['name', 'adequacyPct'],
        propertyOrdering: ['name', 'adequacyPct'],
      },
    },
    strengths: {
      type: Type.ARRAY,
      description: '식단의 강점 (2~4개)',
      items: { type: Type.STRING },
    },
    improvements: {
      type: Type.ARRAY,
      description: '개선점 (2~4개)',
      items: { type: Type.STRING },
    },
    advice: { type: Type.STRING, description: '종합 건강 조언 (2~3문장)' },
  },
  required: [
    'avgDailyCalories',
    'macroRatio',
    'micronutrients',
    'strengths',
    'improvements',
    'advice',
  ],
  propertyOrdering: [
    'avgDailyCalories',
    'macroRatio',
    'micronutrients',
    'strengths',
    'improvements',
    'advice',
  ],
};

// shared/types.ts 의 ShoppingList 과 1:1 대응.
export const SHOPPING_LIST_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    categories: {
      type: Type.ARRAY,
      description: '카테고리별 장보기 항목',
      items: {
        type: Type.OBJECT,
        properties: {
          category: {
            type: Type.STRING,
            enum: ['MEAT', 'VEGETABLE', 'DAIRY', 'GRAIN', 'SEASONING', 'ETC'],
          },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                totalAmount: {
                  type: Type.NUMBER,
                  description: '일주일치 합산 수량',
                },
                unit: { type: Type.STRING },
              },
              required: ['name', 'totalAmount', 'unit'],
              propertyOrdering: ['name', 'totalAmount', 'unit'],
            },
          },
        },
        required: ['category', 'items'],
        propertyOrdering: ['category', 'items'],
      },
    },
  },
  required: ['categories'],
  propertyOrdering: ['categories'],
};
