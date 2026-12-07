import { Inject, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from './config/config.module';
import { AppEnv, ENV } from './config/env';
import { RoomsModule } from './rooms/rooms.module';
import { UsersModule } from './users/users.module';
import { DesksModule } from './desks/desks.module';
import { BookingsModule } from './bookings/bookings.module';
import { DevicesModule } from './devices/devices.module';
import { AuthModule } from './auth/auth.module';
import { Room } from './rooms/room.entity';
import { User } from './users/user.entity';
import { Desk } from './desks/desk.entity';
import { Booking } from './bookings/booking.entity';
import { Device } from './devices/device.entity';
import { DeviceCommand } from './devices/device-command.entity';
import { SensorReading } from './devices/sensor-reading.entity';
import { JwtAuthGuard, RolesGuard } from './common/guards';
import { AllExceptionsFilter } from './common/http-exception.filter';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: AppEnv) => ({
        type: 'postgres' as const,
        host: env.db.host,
        port: env.db.port,
        username: env.db.username,
        password: env.db.password,
        database: env.db.database,
        entities: [Room, User, Desk, Booking, Device, DeviceCommand, SensorReading],
        // Mặc định TẮT: schema thay đổi bằng migrations/*.sql (an toàn với dữ liệu hiện có). Chỉ bật cho DB trống khi phát triển.
        synchronize: env.db.synchronize,
      }),
    }),
    RoomsModule,
    UsersModule,
    DesksModule,
    BookingsModule,
    DevicesModule,
    AuthModule,
  ],
  providers: [
    // Mặc định từ chối: mọi endpoint cần JWT (trừ @Public) và đúng vai trò (@Roles).
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
