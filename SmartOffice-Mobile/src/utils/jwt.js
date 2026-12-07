// Đọc hạn dùng (exp) của JWT để biết phiên đã hết hạn hay chưa KHI KHỞI ĐỘNG LẠI APP. Không xác minh chữ ký (việc đó của server).
// Không bao giờ log hay lưu payload; chỉ trả `exp` (giây) hoặc null.
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function base64UrlToText(value) {
  const input = String(value).replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  let bits = 0; let buffer = 0; let out = '';
  for (const char of input) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) return null;
    buffer = (buffer << 6) | index; bits += 6;
    if (bits >= 8) { bits -= 8; out += String.fromCharCode((buffer >> bits) & 0xff); }
  }
  return out;
}
function jwtExpiry(token) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const json = base64UrlToText(parts[1]);
    const exp = json ? JSON.parse(json).exp : null;
    return Number.isFinite(exp) ? exp : null;
  } catch { return null; }
}
// Hết hạn (hoặc không đọc được hạn) → true. Chừa 30 giây an toàn.
function isTokenExpired(token, nowMs = Date.now()) {
  const exp = jwtExpiry(token);
  return exp === null || exp * 1000 <= nowMs + 30000;
}
// Đọc một claim chuỗi (ví dụ role) từ payload JWT. KHÔNG xác minh chữ ký: chỉ dùng để đối chiếu chéo với phản hồi đăng nhập,
// không bao giờ là bằng chứng cấp quyền (quyền do Backend thực thi).
function jwtClaim(token, name) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try { const json = base64UrlToText(parts[1]); const value = json ? JSON.parse(json)[name] : null; return typeof value === 'string' ? value : null; } catch { return null; }
}
module.exports = { jwtExpiry, isTokenExpired, jwtClaim };
