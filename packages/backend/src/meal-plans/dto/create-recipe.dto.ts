import { IsIn } from 'class-validator';
import type { DayOfWeek, MealTime } from '@recipe-planner/shared';

// ③ "요일·식사 시간 중 하나라도 없으면 생성 안 함" → 둘 다 필수값 검증.
export class CreateRecipeDto {
  @IsIn(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'], {
    message: 'day 는 MON~SUN 중 하나여야 합니다.',
  })
  day!: DayOfWeek;

  @IsIn(['BREAKFAST', 'LUNCH', 'DINNER'], {
    message: 'mealTime 은 BREAKFAST, LUNCH, DINNER 중 하나여야 합니다.',
  })
  mealTime!: MealTime;
}
