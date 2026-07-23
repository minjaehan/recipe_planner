import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import type { NutritionReport as NutritionReportData } from '@recipe-planner/shared';
import { MealPlan } from './meal-plan.entity';

@Entity('nutrition_report')
@Unique('uq_nutrition_plan', ['mealPlanId'])
export class NutritionReport {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id!: string;

  @Column({ name: 'meal_plan_id', type: 'bigint' })
  mealPlanId!: string;

  @Column({ name: 'report_data', type: 'json' })
  reportData!: NutritionReportData;

  @CreateDateColumn({ name: 'created_at', type: 'timestamp' })
  createdAt!: Date;

  @OneToOne(() => MealPlan)
  @JoinColumn({ name: 'meal_plan_id' })
  mealPlan!: MealPlan;
}
