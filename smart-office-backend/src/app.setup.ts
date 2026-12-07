import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppEnv } from './config/env';

const PRIVATE_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/;

/** Cấu hình dùng chung cho ứng dụng thật và ứng dụng trong test tích hợp. */
export function configureApp(app: INestApplication, env: AppEnv) {
  app.use((_req: any, res: any, next: () => void) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.removeHeader('X-Powered-By');
    next();
  });
  // CORS chỉ cho nguồn được liệt kê (CORS_ORIGINS) và, ở môi trường phát triển, mạng nội bộ. Ứng dụng native không cần CORS.
  app.enableCors({
    origin: (origin: string | undefined, callback: (error: Error | null, allow?: boolean) => void) => {
      const ok = !origin || env.cors.origins.includes(origin) || (env.cors.allowPrivateNetwork && PRIVATE_ORIGIN.test(origin));
      callback(null, ok);
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'Accept'],
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  if (env.swaggerEnabled) {
    const config = new DocumentBuilder()
      .setTitle('Smart Office API')
      .setDescription('Quản lý phòng họp, lịch đặt, tài khoản và thiết bị IoT (MQTT) có phân quyền ADMIN/EMPLOYEE')
      .setVersion('2.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api', app, SwaggerModule.createDocument(app, config));
  }
}
