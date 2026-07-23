-- 레시피 플래너 스키마 (MySQL 8.0)
-- 로컬 MySQL과 RDS 양쪽에 실행. synchronize:false 이므로 테이블 수동 생성 필수.
-- ※ RDS 계정에 FK 생성 권한이 없으면 CONSTRAINT(FK) 줄을 제거하고
--   관계는 애플리케이션 레벨에서 관리.

CREATE TABLE meal_plan (
  id                    BIGINT       NOT NULL AUTO_INCREMENT,
  created_at            TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  preferred_ingredients JSON         NOT NULL,          -- string[]
  excluded_ingredients  JSON         NULL,              -- string[] | null
  servings              TINYINT      NOT NULL,          -- 1~8
  difficulty            VARCHAR(10)  NOT NULL,           -- EASY | MEDIUM | HARD
  preferred_cuisine     JSON         NULL,              -- string[] | null
  plan_data             JSON         NULL,              -- WeeklyPlan (생성 후 채움)
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE recipe (
  id            BIGINT       NOT NULL AUTO_INCREMENT,
  meal_plan_id  BIGINT       NOT NULL,
  day_of_week   VARCHAR(3)   NOT NULL,   -- MON..SUN
  meal_time     VARCHAR(10)  NOT NULL,   -- BREAKFAST | LUNCH | DINNER
  recipe_data   JSON         NOT NULL,   -- RecipeDetail
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_recipe_slot (meal_plan_id, day_of_week, meal_time),  -- 캐싱 키
  CONSTRAINT fk_recipe_meal_plan FOREIGN KEY (meal_plan_id)
    REFERENCES meal_plan (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE nutrition_report (
  id            BIGINT     NOT NULL AUTO_INCREMENT,
  meal_plan_id  BIGINT     NOT NULL,
  report_data   JSON       NOT NULL,     -- NutritionReport
  created_at    TIMESTAMP  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_nutrition_plan (meal_plan_id),   -- 1:1
  CONSTRAINT fk_nutrition_meal_plan FOREIGN KEY (meal_plan_id)
    REFERENCES meal_plan (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE shopping_list (
  id            BIGINT     NOT NULL AUTO_INCREMENT,
  meal_plan_id  BIGINT     NOT NULL,
  list_data     JSON       NOT NULL,     -- ShoppingList
  created_at    TIMESTAMP  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_shopping_plan (meal_plan_id),    -- 1:1
  CONSTRAINT fk_shopping_meal_plan FOREIGN KEY (meal_plan_id)
    REFERENCES meal_plan (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
