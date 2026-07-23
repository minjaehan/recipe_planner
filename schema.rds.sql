-- RDS 용 스키마 (FK CONSTRAINT 제거 버전)
-- RDS 계정에 FK 생성 권한이 없을 때 사용. 관계는 애플리케이션 레벨에서 관리.
-- ★ 새 database(schema)를 만들지 않는다. 기존 database 를 먼저 선택한 뒤 실행:
--     USE <기존_스키마_이름>;   (또는 mysql -D <스키마> 로 접속)
-- UNIQUE 캐싱 키는 유지한다.

CREATE TABLE meal_plan (
  id                    BIGINT       NOT NULL AUTO_INCREMENT,
  created_at            TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  preferred_ingredients JSON         NOT NULL,
  excluded_ingredients  JSON         NULL,
  servings              TINYINT      NOT NULL,
  difficulty            VARCHAR(10)  NOT NULL,
  preferred_cuisine     JSON         NULL,
  plan_data             JSON         NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE recipe (
  id            BIGINT       NOT NULL AUTO_INCREMENT,
  meal_plan_id  BIGINT       NOT NULL,
  day_of_week   VARCHAR(3)   NOT NULL,
  meal_time     VARCHAR(10)  NOT NULL,
  recipe_data   JSON         NOT NULL,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_recipe_slot (meal_plan_id, day_of_week, meal_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE nutrition_report (
  id            BIGINT     NOT NULL AUTO_INCREMENT,
  meal_plan_id  BIGINT     NOT NULL,
  report_data   JSON       NOT NULL,
  created_at    TIMESTAMP  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_nutrition_plan (meal_plan_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE shopping_list (
  id            BIGINT     NOT NULL AUTO_INCREMENT,
  meal_plan_id  BIGINT     NOT NULL,
  list_data     JSON       NOT NULL,
  created_at    TIMESTAMP  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_shopping_plan (meal_plan_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
