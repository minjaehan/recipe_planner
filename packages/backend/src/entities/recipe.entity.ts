import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import type {
  DayOfWeek,
  MealTime,
  RecipeDetail,
} from '@recipe-planner/shared';
import { MealPlan } from './meal-plan.entity';

@Entity('recipe')
@Unique('uq_recipe_slot', ['mealPlanId', 'dayOfWeek', 'mealTime'])
export class Recipe {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'meal_plan_id', type: 'bigint' })
  mealPlanId!: string;

  @Column({ name: 'day_of_week', type: 'varchar', length: 3 })
  dayOfWeek!: DayOfWeek;

  @Column({ name: 'meal_time', type: 'varchar', length: 10 })
  mealTime!: MealTime;

  @Column({ name: 'recipe_data', type: 'json' })
  recipeData!: RecipeDetail;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt!: Date;

  @ManyToOne(() => MealPlan, (mealPlan) => mealPlan.recipes)
  @JoinColumn({ name: 'meal_plan_id' })
  mealPlan!: MealPlan;
}
