import { Inject, Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from './user.entity';
import { ChangePasswordDto, CreateUserDto, UpdateUserDto } from './dto/user.dto';
import { AuthUser, Role } from '../common/roles';
import { AppHttpException } from '../common/http-exception.filter';
import { AppEnv, ENV } from '../config/env';

/** Phản hồi an toàn: không có passwordHash/rfidCardId. */
export interface UserView {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  locked: boolean;
  createdAt: Date;
}
export const toUserView = (user: User): UserView => ({
  id: user.id,
  email: user.email,
  fullName: user.fullName,
  role: user.role,
  locked: user.isLocked,
  createdAt: user.createdAt,
});

const isUniqueViolation = (error: any) => error?.code === '23505' || error?.driverError?.code === '23505';
const isForeignKeyViolation = (error: any) => error?.code === '23503' || error?.driverError?.code === '23503';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @Inject(ENV) private readonly env: AppEnv,
  ) {}

  async list(): Promise<UserView[]> {
    return (await this.users.find({ order: { id: 'ASC' } })).map(toUserView);
  }

  async get(id: number): Promise<UserView> {
    return toUserView(await this.mustFind(id));
  }

  async create(dto: CreateUserDto): Promise<UserView> {
    const passwordHash = await bcrypt.hash(dto.password, this.env.security.bcryptRounds);
    try {
      const saved = await this.users.save(this.users.create({ email: dto.email, passwordHash, fullName: dto.fullName, role: dto.role ?? Role.EMPLOYEE }));
      return toUserView(saved);
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppHttpException(409, 'Email đã được sử dụng.', 'EMAIL_TAKEN');
      throw error;
    }
  }

  async update(id: number, dto: UpdateUserDto, actor: AuthUser): Promise<UserView> {
    const user = await this.mustFind(id);
    if (dto.role && dto.role !== user.role && user.role === Role.ADMIN) {
      if (user.id === actor.userId) throw new AppHttpException(409, 'Không thể tự hạ quyền chính mình.', 'SELF_DEMOTE');
      await this.assertNotLastAdmin(user, 'Không thể hạ quyền quản trị viên cuối cùng.');
    }
    if (dto.email !== undefined) user.email = dto.email;
    if (dto.fullName !== undefined) user.fullName = dto.fullName;
    if (dto.role !== undefined) user.role = dto.role;
    try {
      return toUserView(await this.users.save(user));
    } catch (error) {
      if (isUniqueViolation(error)) throw new AppHttpException(409, 'Email đã được sử dụng.', 'EMAIL_TAKEN');
      throw error;
    }
  }

  async setLocked(id: number, locked: boolean, actor: AuthUser): Promise<UserView> {
    const user = await this.mustFind(id);
    if (locked) {
      if (user.id === actor.userId) throw new AppHttpException(409, 'Không thể tự khóa chính mình.', 'SELF_LOCK');
      if (user.role === Role.ADMIN) await this.assertNotLastAdmin(user, 'Không thể khóa quản trị viên cuối cùng.');
    }
    user.isLocked = locked;
    return toUserView(await this.users.save(user));
  }

  async remove(id: number, actor: AuthUser): Promise<{ id: number }> {
    const user = await this.mustFind(id);
    if (user.id === actor.userId) throw new AppHttpException(409, 'Không thể tự xóa chính mình.', 'SELF_DELETE');
    if (user.role === Role.ADMIN) await this.assertNotLastAdmin(user, 'Không thể xóa quản trị viên cuối cùng.');
    try {
      await this.users.delete(id);
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        throw new AppHttpException(409, 'Tài khoản còn lịch đặt phòng liên quan; hãy khóa tài khoản thay vì xóa.', 'USER_HAS_BOOKINGS');
      }
      throw error;
    }
    return { id };
  }

  async changePassword(userId: number, dto: ChangePasswordDto): Promise<{ changed: true }> {
    const user = await this.withHash(userId);
    if (!user || !(await this.verify(dto.currentPassword, user.passwordHash))) {
      throw new AppHttpException(400, 'Mật khẩu hiện tại không đúng.', 'WRONG_PASSWORD');
    }
    if (dto.currentPassword === dto.newPassword) throw new BadRequestException('Mật khẩu mới phải khác mật khẩu hiện tại.');
    user.passwordHash = await bcrypt.hash(dto.newPassword, this.env.security.bcryptRounds);
    await this.users.save(user);
    return { changed: true };
  }

  async updateProfile(userId: number, fullName: string): Promise<UserView> {
    const user = await this.mustFind(userId);
    user.fullName = fullName;
    return toUserView(await this.users.save(user));
  }

  /** Dùng cho đăng nhập: nạp cả passwordHash (mặc định cột này không được select). Email so sánh không phân biệt hoa/thường. */
  findByEmailWithHash(email: string): Promise<User | null> {
    return this.users.createQueryBuilder('u').addSelect('u.passwordHash').where('lower(u.email) = lower(:email)', { email: email.trim() }).getOne();
  }
  findByRfid(rfidCardId: string): Promise<User | null> {
    return this.users.findOneBy({ rfidCardId });
  }
  findById(id: number): Promise<User | null> {
    return this.users.findOneBy({ id });
  }
  countAdmins(): Promise<number> {
    return this.users.count({ where: { role: Role.ADMIN } });
  }
  async createInitialAdmin(email: string, password: string, fullName: string): Promise<User> {
    const passwordHash = await bcrypt.hash(password, this.env.security.bcryptRounds);
    return this.users.save(this.users.create({ email: email.toLowerCase(), passwordHash, fullName, role: Role.ADMIN }));
  }
  /** bcrypt thật sự: mật khẩu lưu dạng văn bản thường (hash không bắt đầu bằng $2) KHÔNG bao giờ được chấp nhận. */
  async verify(password: string, hash: string | undefined | null): Promise<boolean> {
    if (!hash || !/^\$2[aby]\$/.test(hash)) return false;
    return bcrypt.compare(password, hash);
  }
  private withHash(id: number) {
    return this.users.createQueryBuilder('u').addSelect('u.passwordHash').where('u.id = :id', { id }).getOne();
  }
  private async mustFind(id: number): Promise<User> {
    const user = await this.users.findOneBy({ id });
    if (!user) throw new NotFoundException('Không tìm thấy người dùng.');
    return user;
  }
  /** Chặn thao tác làm hệ thống không còn quản trị viên đang hoạt động (chưa bị khóa). */
  private async assertNotLastAdmin(target: User, message: string) {
    const others = await this.users.createQueryBuilder('u').where('u.role = :role AND u.is_locked = false AND u.id <> :id', { role: Role.ADMIN, id: target.id }).getCount();
    if (others < 1) throw new AppHttpException(409, message, 'LAST_ADMIN');
  }
}
