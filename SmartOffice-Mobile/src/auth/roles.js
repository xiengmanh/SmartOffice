const { AppError } = require('../services/apiClient');
const { jwtClaim } = require('../utils/jwt');

// Vai trò ứng dụng hỗ trợ. Backend lưu role là chuỗi tự do (mặc định 'EMPLOYEE'); chỉ hai giá trị này được ánh xạ.
// Kết quả chỉ quyết định GIAO DIỆN nào được hiện; việc cho phép thao tác là của Backend.
const ROLES = { EMPLOYEE: 'employee', ADMIN: 'admin' };
function normalizeRole(raw) {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return value === 'admin' ? ROLES.ADMIN : value === 'employee' ? ROLES.EMPLOYEE : null;
}
// user.role (phản hồi đăng nhập/đã lưu) phải hợp lệ; ở REAL còn phải khớp claim `role` của JWT. Không đọc env/localStorage.
function resolveRole(user, token, { demo = false } = {}) {
  const role = normalizeRole(user?.role);
  if (!role) throw new AppError('ROLE_INVALID', 'Vai trò tài khoản không hợp lệ hoặc chưa được ứng dụng hỗ trợ. Liên hệ quản trị viên.');
  if (!demo && normalizeRole(jwtClaim(token, 'role')) !== role) throw new AppError('ROLE_MISMATCH', 'Thông tin vai trò không nhất quán với phiên đăng nhập. Vui lòng đăng nhập lại.');
  return role;
}
const isAdmin = user => user?.appRole === ROLES.ADMIN;
module.exports = { ROLES, normalizeRole, resolveRole, isAdmin };
