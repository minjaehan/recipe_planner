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
