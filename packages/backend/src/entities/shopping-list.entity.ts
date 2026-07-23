import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import type { ShoppingList as ShoppingListData } from '@recipe-planner/shared';
import { MealPlan } from './meal-plan.entity';

@Entity('shopping_list')
@Unique('uq_shopping_plan', ['mealPlanId'])
export class ShoppingList {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'meal_plan_id', type: 'bigint' })
  mealPlanId!: string;

  @Column({ name: 'list_data', type: 'json' })
  listData!: ShoppingListData;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt!: Date;

  @OneToOne(() => MealPlan)
  @JoinColumn({ name: 'meal_plan_id' })
  mealPlan!: MealPlan;
}
