// Nhãn hiển thị cho người dùng. CHỈ dùng để hiển thị: giá trị gốc (role, status) trong Redux/API không bị đổi.
// Giá trị chưa biết được hiển thị nguyên văn thay vì bị đoán nghĩa, vì contract Backend chưa được xác nhận.
const ROLES = { employee: 'Nhân viên', manager: 'Quản lý', admin: 'Quản trị viên' };
function roleLabel(role) {
  if (role === undefined || role === null || role === '') return null;
  return ROLES[String(role).trim().toLowerCase()] || String(role);
}
module.exports = { roleLabel };
