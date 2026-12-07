import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Room } from './room.entity';
import { CreateRoomDto, UpdateRoomDto } from './dto/room.dto';
import { AppHttpException } from '../common/http-exception.filter';

const code = (error: any) => error?.code ?? error?.driverError?.code;

@Injectable()
export class RoomsService {
  constructor(@InjectRepository(Room) private readonly rooms: Repository<Room>) {}

  findAll(): Promise<Room[]> {
    return this.rooms.find({ order: { id: 'ASC' } });
  }

  async findOne(id: number): Promise<Room> {
    const room = await this.rooms.findOneBy({ id });
    if (!room) throw new NotFoundException('Không tìm thấy phòng.');
    return room;
  }

  async create(dto: CreateRoomDto): Promise<Room> {
    try {
      return await this.rooms.save(this.rooms.create(dto));
    } catch (error) {
      if (code(error) === '23505') throw new AppHttpException(409, 'Tên phòng đã tồn tại.', 'ROOM_NAME_TAKEN');
      throw error;
    }
  }

  async update(id: number, dto: UpdateRoomDto): Promise<Room> {
    const room = await this.findOne(id);
    Object.assign(room, dto);
    try {
      return await this.rooms.save(room);
    } catch (error) {
      if (code(error) === '23505') throw new AppHttpException(409, 'Tên phòng đã tồn tại.', 'ROOM_NAME_TAKEN');
      throw error;
    }
  }

  /** Khóa ngoại RESTRICT: phòng còn thiết bị hoặc còn lịch đặt (kể cả lịch đã qua/hủy) thì không xóa được, thay vì mất dữ liệu liên quan. */
  async remove(id: number): Promise<{ id: number }> {
    await this.findOne(id);
    try {
      await this.rooms.delete(id);
    } catch (error) {
      if (code(error) === '23503') {
        throw new AppHttpException(409, 'Phòng còn thiết bị hoặc lịch đặt liên quan. Hãy chuyển/xóa thiết bị và hủy lịch trước (hoặc đặt trạng thái "đang dùng").', 'ROOM_IN_USE');
      }
      throw error;
    }
    return { id };
  }
}
