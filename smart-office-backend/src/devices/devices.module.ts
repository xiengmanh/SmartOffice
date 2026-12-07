import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Device } from './device.entity';
import { DeviceCommand } from './device-command.entity';
import { Room } from '../rooms/room.entity';
import { DevicesService } from './devices.service';
import { DevicesController } from './devices.controller';
import { MqttService } from './mqtt.service';
import { SensorReading } from './sensor-reading.entity';
import { EnvironmentService } from './environment.service';
import { EnvironmentController } from './environment.controller';
import { UsersModule } from '../users/users.module';
import { BookingsModule } from '../bookings/bookings.module';

@Module({
  imports: [TypeOrmModule.forFeature([Device, DeviceCommand, Room, SensorReading]), UsersModule, BookingsModule],
  controllers: [DevicesController, EnvironmentController],
  providers: [DevicesService, MqttService, EnvironmentService],
  exports: [DevicesService, MqttService],
})
export class DevicesModule {}
