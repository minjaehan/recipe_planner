import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type {
  Difficulty,
  WeeklyPlan,
} from '@recipe-planner/shared';
import { Recipe } from './recipe.entity';

@Entity('meal_plan')
export class MealPlan {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt!: Date;

  @Column({ name: 'preferred_ingredients', type: 'json' })
  preferredIngredients!: string[];

  @Column({ name: 'excluded_ingredients', type: 'json', nullable: true })
  excludedIngredients!: string[] | null;

  @Column({ type: 'tinyint' })
  servings!: number;

  @Column({ type: 'varchar', length: 10 })
  difficulty!: Difficulty;

  @Column({ name: 'preferred_cuisine', type: 'json', nullable: true })
  preferredCuisine!: string[] | null;

  @Column({ name: 'plan_data', type: 'json', nullable: true })
  planData!: WeeklyPlan | null;

  @OneToMany(() => Recipe, (recipe) => recipe.mealPlan)
  recipes!: Recipe[];
}
