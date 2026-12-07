import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BookingsService, BookingView } from './bookings.service';
import { CreateBookingDto, UpdateBookingDto } from './dto/booking.dto';
import { AuthUser } from '../common/roles';
import { CurrentUser } from '../common/current-user';

const toInt = (value?: string) => (value && /^\d+$/.test(value) ? Number(value) : undefined);

@ApiTags('Bookings')
@ApiBearerAuth()
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  /** ADMIN: toàn bộ lịch (lọc userId/roomId). EMPLOYEE: chỉ lịch của chính mình. */
  @Get()
  list(@CurrentUser() user: AuthUser, @Query('userId') userId?: string, @Query('roomId') roomId?: string): Promise<BookingView[]> {
    return this.bookings.list(user, { userId: toInt(userId), roomId: toInt(roomId) });
  }

  @Get('me')
  mine(@CurrentUser() user: AuthUser): Promise<BookingView[]> {
    return this.bookings.list({ ...user, role: 'EMPLOYEE' as any });
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<BookingView> {
    return this.bookings.get(id, user);
  }

  @Post()
  create(@Body() dto: CreateBookingDto, @CurrentUser() user: AuthUser): Promise<BookingView> {
    return this.bookings.create(dto, user);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateBookingDto, @CurrentUser() user: AuthUser): Promise<BookingView> {
    return this.bookings.update(id, dto, user);
  }

  /** Hủy lịch (xóa mềm: status = CANCELLED, giữ lịch sử). */
  @Delete(':id')
  @HttpCode(200)
  cancel(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser): Promise<BookingView> {
    return this.bookings.cancel(id, user);
  }
}
