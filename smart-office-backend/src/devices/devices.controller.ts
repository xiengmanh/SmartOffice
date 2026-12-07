import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CommandView, DeviceView, DevicesService } from './devices.service';
import { ControlDeviceDto, CreateDeviceDto, UpdateDeviceDto } from './dto/device.dto';
import { AuthUser, Role, Roles } from '../common/roles';
import { CurrentUser } from '../common/current-user';

@ApiTags('Devices')
@ApiBearerAuth()
@Controller('devices')
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  @Get()
  list(@Query('roomId') roomId?: string): Promise<DeviceView[]> {
    return this.devices.list(roomId && /^\d+$/.test(roomId) ? Number(roomId) : undefined);
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number): Promise<DeviceView> {
    return this.devices.get(id);
  }

  @Roles(Role.ADMIN)
  @Post()
  create(@Body() dto: CreateDeviceDto): Promise<DeviceView> {
    return this.devices.create(dto);
  }

  @Roles(Role.ADMIN)
  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateDeviceDto): Promise<DeviceView> {
    return this.devices.update(id, dto);
  }

  @Roles(Role.ADMIN)
  @Delete(':id')
  @HttpCode(200)
  remove(@Param('id', ParseIntPipe) id: number): Promise<{ id: number }> {
    return this.devices.remove(id);
  }

  /** Gửi lệnh bật/tắt. Trả { command (PENDING), device }; kết quả thật do thiết bị xác nhận (xem GET .../commands/:commandId). */
  @Patch(':id/control')
  @HttpCode(200)
  control(@Param('id', ParseIntPipe) id: number, @Body() dto: ControlDeviceDto, @CurrentUser() user: AuthUser): Promise<{ command: CommandView; device: DeviceView }> {
    return this.devices.control(id, dto, user);
  }

  @Get(':id/commands/:commandId')
  command(@Param('id', ParseIntPipe) id: number, @Param('commandId') commandId: string, @CurrentUser() user: AuthUser): Promise<CommandView> {
    return this.devices.getCommand(id, commandId, user);
  }
}
