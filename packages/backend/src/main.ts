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
  const host = process.env.HOST || '127.0.0.1';
  // Windows + Node 에서 0.0.0.0 / :: 바인딩이 간헐적으로 listen EFAULT 를 내므로
  // 로컬은 루프백(127.0.0.1)으로 바인딩. 배포(EC2)에서는 HOST=0.0.0.0 으로 오버라이드.
  await app.listen(port, host);
  console.log(`[backend] listening on http://${host}:${port}`);
}

bootstrap();
