import { SetMetadata } from '@nestjs/common';

export enum Role {
  ADMIN = 'ADMIN',
  EMPLOYEE = 'EMPLOYEE',
}

export const ROLES_KEY = 'roles';
export const IS_PUBLIC_KEY = 'isPublic';

/** Chỉ các vai trò liệt kê mới được gọi endpoint này. Không khai báo = mọi tài khoản đã đăng nhập. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
/** Endpoint không cần đăng nhập (mặc định mọi endpoint đều bắt buộc JWT). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export interface AuthUser {
  userId: number;
  email: string;
  role: Role;
  fullName: string;
}
