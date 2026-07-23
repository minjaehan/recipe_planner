import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import type { Difficulty, PlannerInput } from '@recipe-planner/shared';

export class CreateMealPlanDto implements PlannerInput {
  @IsArray()
  @ArrayNotEmpty({ message: '선호 식재료를 최소 1개 이상 입력하세요.' })
  @ArrayMaxSize(20)
  @IsString({ each: true })
  preferredIngredients!: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  excludedIngredients?: string[];

  @IsInt()
  @Min(1)
  @Max(8)
  servings!: number;

  @IsIn(['EASY', 'MEDIUM', 'HARD'])
  difficulty!: Difficulty;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  preferredCuisine?: string[];
}
