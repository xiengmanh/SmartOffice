import { Inject, Injectable, Logger, OnApplicationBootstrap, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UsersService, toUserView, UserView } from '../users/users.service';
import { LoginThrottle } from '../common/login-throttle';
import { AppHttpException } from '../common/http-exception.filter';
import { AppEnv, ENV } from '../config/env';
import { Role } from '../common/roles';

// Hash giả để thời gian phản hồi không tiết lộ email có tồn tại hay không.
const DUMMY_HASH = bcrypt.hashSync('smart-office-dummy', 10);

@Injectable()
export class AuthService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly throttle: LoginThrottle,
    @Inject(ENV) private readonly env: AppEnv,
  ) {}

  /**
   * Tạo quản trị viên đầu tiên từ biến môi trường CHỈ KHI hệ thống chưa có ADMIN nào.
   * Không bao giờ ghi đè hay đổi mật khẩu tài khoản hiện có.
   */
  async onApplicationBootstrap() {
    const { email, password, fullName } = this.env.bootstrapAdmin;
    if (!email || !password) return;
    try {
      if ((await this.users.countAdmins()) > 0) return;
      if (await this.users.findByEmailWithHash(email)) {
        this.logger.warn('BOOTSTRAP_ADMIN_EMAIL đã tồn tại với vai trò khác; bỏ qua (không ghi đè dữ liệu hiện có).');
        return;
      }
      await this.users.createInitialAdmin(email, password, fullName);
      this.logger.log(`Đã tạo quản trị viên khởi tạo ${email}`);
    } catch (error) {
      this.logger.error(`Không tạo được quản trị viên khởi tạo: ${(error as Error).message}`);
    }
  }

  /** Đăng ký công khai (nếu được bật) LUÔN tạo EMPLOYEE; client không thể chọn vai trò. */
  async register(data: { email: string; password: string; fullName: string }): Promise<UserView> {
    if (!this.env.security.allowSelfRegistration) {
      throw new AppHttpException(403, 'Hệ thống không cho phép tự đăng ký. Hãy liên hệ quản trị viên.', 'REGISTRATION_DISABLED');
    }
    return this.users.create({ email: data.email, password: data.password, fullName: data.fullName, role: Role.EMPLOYEE });
  }

  async login(email: string, password: string, ip: string) {
    const key = `${email.trim().toLowerCase()}|${ip}`;
    const { loginMaxAttempts, loginWindowMs } = this.env.security;
    if (this.throttle.isBlocked(key, loginMaxAttempts, loginWindowMs)) {
      throw new AppHttpException(429, 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ít phút.', 'TOO_MANY_ATTEMPTS');
    }
    const user = await this.users.findByEmailWithHash(email);
    const valid = user ? await this.users.verify(password, user.passwordHash) : (await bcrypt.compare(password, DUMMY_HASH), false);
    if (!user || !valid) {
      this.throttle.fail(key, loginWindowMs);
      throw new UnauthorizedException('Sai email hoặc mật khẩu');
    }
    if (user.isLocked) throw new AppHttpException(403, 'Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.', 'ACCOUNT_LOCKED');
    this.throttle.reset(key);
    const payload = { sub: user.id, email: user.email, role: user.role };
    return { access_token: this.jwt.sign(payload), user: toUserView(user) };
  }
}
