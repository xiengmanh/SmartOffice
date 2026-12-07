import { BadRequestException, HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Booking, BookingStatus } from './booking.entity';
import { Room } from '../rooms/room.entity';
import { User } from '../users/user.entity';
import { CreateBookingDto, UpdateBookingDto } from './dto/booking.dto';
import { AuthUser, Role } from '../common/roles';
import { AppHttpException } from '../common/http-exception.filter';
import { BookingEngine, BookingSlot, BookingStore } from '../workup';

export interface BookingView {
  id: number;
  userId: number;
  userName: string | null;
  roomId: number | null;
  deskId: number | null;
  roomName: string | null;
  title: string | null;
  attendeeCount: number | null;
  startTime: string;
  endTime: string;
  status: BookingStatus;
  createdAt: string;
}

const MAX_DURATION_MS = 12 * 3600 * 1000;
const PAST_TOLERANCE_MS = 60 * 1000;
const dbCode = (error: any) => error?.code ?? error?.driverError?.code;

@Injectable()
export class BookingsService {
  constructor(
    @InjectRepository(Booking) private readonly bookings: Repository<Booking>,
    @InjectRepository(Room) private readonly rooms: Repository<Room>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  private view(booking: Booking, roomName: string | null, userName: string | null, now = Date.now()): BookingView {
    // Lịch CONFIRMED đã kết thúc được hiển thị là COMPLETED (suy ra từ thời gian, không cần job nền).
    const status: BookingStatus = booking.status === 'CONFIRMED' && booking.endTime.getTime() < now ? 'COMPLETED' : booking.status;
    return {
      id: booking.id, userId: booking.userId, userName, roomId: booking.roomId, deskId: booking.deskId, roomName,
      title: booking.title, attendeeCount: booking.attendeeCount, startTime: booking.startTime.toISOString(), endTime: booking.endTime.toISOString(),
      status, createdAt: booking.createdAt.toISOString(),
    };
  }

  private async present(list: Booking[]): Promise<BookingView[]> {
    if (!list.length) return [];
    const roomIds = [...new Set(list.map((b) => b.roomId).filter((id): id is number => id !== null))];
    const userIds = [...new Set(list.map((b) => b.userId))];
    const rooms = roomIds.length ? await this.rooms.createQueryBuilder('r').where('r.id IN (:...roomIds)', { roomIds }).getMany() : [];
    const users = await this.users.createQueryBuilder('u').where('u.id IN (:...userIds)', { userIds }).getMany();
    const roomName = new Map(rooms.map((r) => [r.id, r.name]));
    const userName = new Map(users.map((u) => [u.id, u.fullName]));
    return list.map((b) => this.view(b, b.roomId !== null ? roomName.get(b.roomId) ?? null : null, userName.get(b.userId) ?? null));
  }

  /** ADMIN thấy tất cả (có thể lọc); EMPLOYEE chỉ thấy lịch của chính mình, bất kể tham số. */
  async list(actor: AuthUser, filter: { userId?: number; roomId?: number } = {}): Promise<BookingView[]> {
    const qb = this.bookings.createQueryBuilder('b').orderBy('b.start_time', 'DESC').addOrderBy('b.id', 'DESC');
    if (actor.role === Role.ADMIN) {
      if (filter.userId) qb.andWhere('b.user_id = :userId', { userId: filter.userId });
      if (filter.roomId) qb.andWhere('b.room_id = :roomId', { roomId: filter.roomId });
    } else {
      qb.andWhere('b.user_id = :me', { me: actor.userId });
    }
    return this.present(await qb.getMany());
  }

  async get(id: number, actor: AuthUser): Promise<BookingView> {
    return (await this.present([await this.mustAccess(id, actor)]))[0];
  }

  async create(dto: CreateBookingDto, actor: AuthUser): Promise<BookingView> {
    if (!!dto.roomId === !!dto.deskId) throw new BadRequestException('Chọn đúng một đối tượng đặt: phòng (roomId) hoặc bàn (deskId).');
    const { start, end } = this.parseRange(dto.startTime, dto.endTime);
    if (start.getTime() < Date.now() - PAST_TOLERANCE_MS) throw new AppHttpException(400, 'Không thể đặt lịch trong quá khứ.', 'BOOKING_IN_PAST');

    let userId = actor.userId;
    if (dto.userId && dto.userId !== actor.userId && actor.role === Role.ADMIN) {
      const target = await this.users.findOneBy({ id: dto.userId });
      if (!target || target.isLocked) throw new NotFoundException('Không tìm thấy người dùng hợp lệ để đặt hộ.');
      userId = target.id;
    }

    if (dto.roomId) {
      const room = await this.rooms.findOneBy({ id: dto.roomId });
      if (!room) throw new NotFoundException('Không tìm thấy phòng.');
      if (dto.attendeeCount && dto.attendeeCount > room.capacity) {
        throw new AppHttpException(400, `Số người tham gia vượt sức chứa tối đa (${room.capacity}).`, 'OVER_CAPACITY');
      }
    }
    // Workup BookingEngine: kiểm tra đúng một đối tượng, khoảng thời gian, trùng lịch (qua store), rồi lưu CONFIRMED.
    // Ràng buộc EXCLUDE của PostgreSQL vẫn là chốt chặn cuối cho request đồng thời (rethrow → 409).
    const engine = new BookingEngine(this.workupStore({ title: dto.title || null, attendeeCount: dto.attendeeCount ?? null }));
    let saved: BookingSlot;
    try {
      saved = await engine.create({ userId, roomId: dto.roomId, deskId: dto.deskId, startTime: start, endTime: end });
    } catch (error) {
      this.fromWorkupError(error);
    }
    return (await this.present([saved as Booking]))[0];
  }

  async update(id: number, dto: UpdateBookingDto, actor: AuthUser): Promise<BookingView> {
    const booking = await this.mustAccess(id, actor);
    this.assertActive(booking);
    const start = dto.startTime ? new Date(dto.startTime) : booking.startTime;
    const end = dto.endTime ? new Date(dto.endTime) : booking.endTime;
    this.parseRange(start.toISOString(), end.toISOString());
    if (dto.startTime && start.getTime() !== booking.startTime.getTime() && start.getTime() < Date.now() - PAST_TOLERANCE_MS) {
      throw new AppHttpException(400, 'Không thể dời lịch về quá khứ.', 'BOOKING_IN_PAST');
    }
    if (end.getTime() < Date.now()) throw new AppHttpException(400, 'Giờ kết thúc không được ở quá khứ.', 'BOOKING_IN_PAST');
    if (dto.attendeeCount && booking.roomId) {
      const room = await this.rooms.findOneBy({ id: booking.roomId });
      if (room && dto.attendeeCount > room.capacity) throw new AppHttpException(400, `Số người tham gia vượt sức chứa tối đa (${room.capacity}).`, 'OVER_CAPACITY');
    }
    await this.assertNoConflict({ roomId: booking.roomId, deskId: booking.deskId, start, end, exceptId: booking.id });
    booking.startTime = start;
    booking.endTime = end;
    if (dto.title !== undefined) booking.title = dto.title || null;
    if (dto.attendeeCount !== undefined) booking.attendeeCount = dto.attendeeCount;
    try {
      return (await this.present([await this.bookings.save(booking)]))[0];
    } catch (error) {
      this.rethrow(error);
    }
  }

  async cancel(id: number, actor: AuthUser): Promise<BookingView> {
    const booking = await this.mustAccess(id, actor);
    this.assertActive(booking);
    booking.status = 'CANCELLED';
    booking.cancelledAt = new Date();
    return (await this.present([await this.bookings.save(booking)]))[0];
  }

  /** Đặt chỗ đang hiệu lực của người dùng cho một phòng (cho phép sớm `leadMinutes` phút) — dùng để phân quyền điều khiển thiết bị. */
  async hasActiveRoomBooking(userId: number, roomId: number, leadMinutes: number, now = new Date()): Promise<boolean> {
    const count = await this.bookings.createQueryBuilder('b')
      .where('b.user_id = :userId AND b.room_id = :roomId AND b.status = :status', { userId, roomId, status: 'CONFIRMED' })
      .andWhere('b.start_time <= :soon AND b.end_time >= :now', { soon: new Date(now.getTime() + leadMinutes * 60000), now })
      .getCount();
    return count > 0;
  }

  /** Lịch đang diễn ra của người dùng (dùng cho RFID) — qua Workup BookingEngine.findActiveForUser. */
  async findActiveBookingForUser(userId: number): Promise<Booking | null> {
    return (await new BookingEngine(this.workupStore()).findActiveForUser(userId, new Date())) as Booking | null;
  }

  // ── Workup BookingEngine: lưu trữ bằng TypeORM ──
  /**
   * BookingStore của Workup trên bảng bookings. `extra` là các cột riêng của Smart Office (tiêu đề, số người) mà BookingSlot không có.
   * update() không được cung cấp: check-in/check-out của SDK chưa được phê duyệt và CSDL chưa có cột tương ứng.
   */
  private workupStore(extra: Pick<Booking, 'title' | 'attendeeCount'> = { title: null, attendeeCount: null }): BookingStore {
    return {
      findOverlapping: async (resource, start, end) => {
        const qb = this.bookings.createQueryBuilder('b')
          .where('b.status = :status', { status: 'CONFIRMED' })
          .andWhere('b.start_time < :end AND b.end_time > :start', { start, end });
        if (resource.roomId) qb.andWhere('b.room_id = :roomId', { roomId: resource.roomId });
        else qb.andWhere('b.desk_id = :deskId', { deskId: resource.deskId });
        return qb.getOne();
      },
      save: async (slot) => {
        try {
          return await this.bookings.save(this.bookings.create({
            userId: slot.userId, roomId: slot.roomId ?? null, deskId: slot.deskId ?? null, title: extra.title, attendeeCount: extra.attendeeCount,
            startTime: slot.startTime, endTime: slot.endTime, status: slot.status,
          }));
        } catch (error) {
          this.rethrow(error);
        }
      },
      findActiveForUser: (userId, at) => this.bookings.createQueryBuilder('b')
        .where('b.user_id = :userId AND b.status = :status', { userId, status: 'CONFIRMED' })
        .andWhere('b.start_time <= :now AND b.end_time >= :now', { now: at })
        .getOne(),
      update: async () => { throw new Error('Workup check-in/check-out is not enabled in Smart Office'); },
    };
  }

  /** Lỗi của BookingEngine (Error thường) → mã lỗi HTTP của Smart Office. Lỗi đã là HTTP (409 từ EXCLUDE, 404) giữ nguyên. */
  private fromWorkupError(error: unknown): never {
    if (error instanceof HttpException) throw error;
    const message = (error as Error)?.message ?? '';
    if (message === 'The selected time overlaps an existing booking') throw new AppHttpException(409, 'Khung giờ này đã có người đặt trước!', 'BOOKING_CONFLICT');
    if (message === 'Choose exactly one room or desk') throw new BadRequestException('Chọn đúng một đối tượng đặt: phòng (roomId) hoặc bàn (deskId).');
    if (message === 'Booking end time must be after a valid start time') throw new BadRequestException('Thời gian kết thúc phải lớn hơn thời gian bắt đầu.');
    if (message === 'A valid userId is required') throw new BadRequestException('Người đặt không hợp lệ.');
    throw error;
  }

  // ── nội bộ ──
  private parseRange(startIso: string, endIso: string) {
    const start = new Date(startIso);
    const end = new Date(endIso);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw new BadRequestException('Thời gian không hợp lệ.');
    if (start >= end) throw new BadRequestException('Thời gian kết thúc phải lớn hơn thời gian bắt đầu.');
    if (end.getTime() - start.getTime() > MAX_DURATION_MS) throw new AppHttpException(400, 'Một lịch đặt tối đa 12 giờ.', 'BOOKING_TOO_LONG');
    return { start, end };
  }

  private async assertNoConflict(args: { roomId: number | null; deskId: number | null; start: Date; end: Date; exceptId?: number }) {
    const qb = this.bookings.createQueryBuilder('b')
      .where('b.status = :status', { status: 'CONFIRMED' })
      .andWhere('b.start_time < :end AND b.end_time > :start', { start: args.start, end: args.end });
    if (args.roomId) qb.andWhere('b.room_id = :roomId', { roomId: args.roomId });
    else qb.andWhere('b.desk_id = :deskId', { deskId: args.deskId });
    if (args.exceptId) qb.andWhere('b.id <> :exceptId', { exceptId: args.exceptId });
    if (await qb.getExists()) throw new AppHttpException(409, 'Khung giờ này đã có người đặt trước!', 'BOOKING_CONFLICT');
  }

  /** Request đồng thời: ràng buộc EXCLUDE của PostgreSQL (23P01) là chốt chặn cuối cùng. */
  private rethrow(error: unknown): never {
    const code = dbCode(error);
    if (code === '23P01') throw new AppHttpException(409, 'Khung giờ này đã có người đặt trước!', 'BOOKING_CONFLICT');
    if (code === '23503') throw new NotFoundException('Phòng hoặc người dùng không tồn tại.');
    throw error;
  }

  private async mustAccess(id: number, actor: AuthUser): Promise<Booking> {
    const booking = await this.bookings.findOneBy({ id });
    // Người khác sở hữu → 404 (không xác nhận sự tồn tại của lịch đó).
    if (!booking || (actor.role !== Role.ADMIN && booking.userId !== actor.userId)) throw new NotFoundException('Không tìm thấy lịch đặt.');
    return booking;
  }

  private assertActive(booking: Booking) {
    if (booking.status !== 'CONFIRMED' || booking.endTime.getTime() < Date.now()) {
      throw new AppHttpException(409, 'Chỉ thao tác được với lịch đang hiệu lực.', 'BOOKING_NOT_ACTIVE');
    }
  }
}
