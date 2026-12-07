import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AppEnv, ENV } from '../config/env';
import { UsersService } from '../users/users.service';
import { AuthUser } from '../common/roles';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @Inject(ENV) env: AppEnv,
    private readonly users: UsersService,
  ) {
    super({ jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(), ignoreExpiration: false, secretOrKey: env.jwt.secret });
  }

  /**
   * Mỗi request đọc lại người dùng từ DB: tài khoản bị khóa/xóa hoặc đổi vai trò có hiệu lực NGAY,
   * không phụ thuộc claim cũ trong token (token hết hạn bị passport-jwt từ chối trước khi tới đây).
   */
  async validate(payload: { sub?: number }): Promise<AuthUser> {
    const user = payload?.sub ? await this.users.findById(payload.sub) : null;
    if (!user || user.isLocked) throw new UnauthorizedException('Phiên đăng nhập không còn hiệu lực.');
    return { userId: user.id, email: user.email, role: user.role, fullName: user.fullName };
  }
}
