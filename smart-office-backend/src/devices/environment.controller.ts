import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { EnvironmentService, RoomEnvironment } from './environment.service';

/** Môi trường phòng (nhiệt độ/độ ẩm đo bởi cảm biến). Mọi tài khoản đã đăng nhập được xem (giống danh sách phòng). */
@ApiTags('Environment')
@ApiBearerAuth()
@Controller('environment')
export class EnvironmentController {
  constructor(private readonly environment: EnvironmentService) {}

  @Get()
  latest(): Promise<RoomEnvironment[]> {
    return this.environment.latestAll();
  }

  @Get('rooms/:roomId')
  history(@Param('roomId', ParseIntPipe) roomId: number, @Query('hours') hours?: string) {
    return this.environment.history(roomId, hours && /^\d+$/.test(hours) ? Number(hours) : 24);
  }
}
