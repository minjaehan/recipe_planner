import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // 프론트(S3/Vite dev)에서의 호출 허용
  app.enableCors();

  // DTO 검증 전역 적용 (단계 1에서 입력 검증에 사용)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  const port = Number(process.env.PORT) || 3000;
  await app.listen(port);
  console.log(`[backend] listening on http://localhost:${port}`);
}

bootstrap();
