import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export const DEVICE_TYPES = ['LIGHT', 'AC', 'FAN', 'PROJECTOR', 'SENSOR', 'RFID_READER'];
/** Loại điều khiển được bằng lệnh bật/tắt. AC có thêm nhiệt độ cài đặt, FAN có thêm mức tốc độ. */
export const CONTROLLABLE_TYPES = ['LIGHT', 'AC', 'FAN', 'PROJECTOR'];
export const FAN_SPEEDS = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type FanSpeed = (typeof FAN_SPEEDS)[number];
export const AC_MIN_TEMP = 16;
export const AC_MAX_TEMP = 30;
export const AC_DEFAULT_TEMP = 26;
export const FAN_DEFAULT_SPEED: FanSpeed = 'LOW';
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);

export class CreateDeviceDto {
  @ApiProperty({ example: 'LIGHT-VIP01' })
  @Transform(upper)
  @IsString()
  @Matches(/^[A-Z0-9][A-Z0-9_-]{2,49}$/, { message: 'Mã thiết bị 3–50 ký tự: chữ, số, gạch ngang hoặc gạch dưới.' })
  deviceCode: string;

  @ApiProperty({ example: 'Đèn chính Phòng VIP 01' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @ApiProperty({ enum: DEVICE_TYPES })
  @Transform(upper)
  @IsIn(DEVICE_TYPES, { message: 'Loại thiết bị không hợp lệ.' })
  type: string;

  @ApiPropertyOptional({ example: 1 })
  @IsInt()
  @Min(1)
  @IsOptional()
  roomId?: number;
}

export class UpdateDeviceDto {
  @ApiPropertyOptional()
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ enum: DEVICE_TYPES })
  @Transform(upper)
  @IsIn(DEVICE_TYPES)
  @IsOptional()
  type?: string;

  /** null = bỏ gán khỏi phòng. */
  @ApiPropertyOptional({ nullable: true })
  @IsInt()
  @Min(1)
  @IsOptional()
  roomId?: number | null;
}

export class ControlDeviceDto {
  @ApiProperty({ enum: ['ON', 'OFF'] })
  @Transform(upper)
  @IsIn(['ON', 'OFF'], { message: 'status phải là ON hoặc OFF.' })
  status: 'ON' | 'OFF';

  @ApiPropertyOptional({ description: 'mã 8–64 ký tự do client sinh; gửi lại cùng giá trị sẽ không tạo lệnh mới (idempotent).' })
  @Matches(/^[A-Za-z0-9_-]{8,64}$/, { message: 'commandId gồm 8–64 ký tự chữ, số, gạch ngang hoặc gạch dưới.' })
  @IsOptional()
  commandId?: string;

  @ApiPropertyOptional({ minimum: AC_MIN_TEMP, maximum: AC_MAX_TEMP, description: 'Chỉ cho AC: nhiệt độ cài đặt (°C, số nguyên). Thiếu → giữ giá trị hiện tại (mặc định 26).' })
  @IsInt({ message: 'temperature phải là số nguyên.' })
  @Min(AC_MIN_TEMP, { message: `temperature từ ${AC_MIN_TEMP} đến ${AC_MAX_TEMP}°C.` })
  @Max(AC_MAX_TEMP, { message: `temperature từ ${AC_MIN_TEMP} đến ${AC_MAX_TEMP}°C.` })
  @IsOptional()
  temperature?: number;

  @ApiPropertyOptional({ enum: FAN_SPEEDS, description: 'Chỉ cho FAN: mức tốc độ. Thiếu → giữ mức hiện tại (mặc định LOW).' })
  @Transform(upper)
  @IsIn(FAN_SPEEDS as unknown as string[], { message: 'speed phải là LOW, MEDIUM hoặc HIGH.' })
  @IsOptional()
  speed?: FanSpeed;
}
