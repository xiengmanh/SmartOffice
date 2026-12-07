import { Transform } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateBookingDto {
  /** Chỉ ADMIN được đặt hộ người khác; với EMPLOYEE trường này bị bỏ qua (danh tính lấy từ JWT). */
  @ApiPropertyOptional({ description: 'Chỉ ADMIN: đặt hộ người dùng này' })
  @IsInt()
  @IsOptional()
  userId?: number;

  @ApiPropertyOptional({ example: 1 })
  @IsInt()
  @Min(1)
  @IsOptional()
  roomId?: number;

  @ApiPropertyOptional({ example: 1 })
  @IsInt()
  @Min(1)
  @IsOptional()
  deskId?: number;

  @ApiProperty({ example: '2026-12-01T09:00:00+07:00' })
  @IsDateString({ strict: false })
  startTime: string;

  @ApiProperty({ example: '2026-12-01T10:30:00+07:00' })
  @IsDateString({ strict: false })
  endTime: string;

  @ApiPropertyOptional({ example: 'Họp kế hoạch tuần' })
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  @IsOptional()
  title?: string;

  @ApiPropertyOptional({ example: 4 })
  @IsInt()
  @Min(1)
  @Max(1000)
  @IsOptional()
  attendeeCount?: number;
}

export class UpdateBookingDto {
  @ApiPropertyOptional()
  @IsDateString({ strict: false })
  @IsOptional()
  startTime?: string;

  @ApiPropertyOptional()
  @IsDateString({ strict: false })
  @IsOptional()
  endTime?: string;

  @ApiPropertyOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  @IsOptional()
  title?: string;

  @ApiPropertyOptional()
  @IsInt()
  @Min(1)
  @Max(1000)
  @IsOptional()
  attendeeCount?: number;
}
