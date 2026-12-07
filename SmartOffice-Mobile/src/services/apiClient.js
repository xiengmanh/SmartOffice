class AppError extends Error {
  constructor(code, message, status = 0) { super(message); this.code = code; this.status = status; }
}
// Thông điệp lỗi của server (NestJS: { message: string | string[], error, statusCode }): chỉ nhận chuỗi ngắn.
function serverMessage(data) {
  const value = data && typeof data === 'object' ? data.message : null;
  const text = Array.isArray(value) ? value.filter(item => typeof item === 'string').join('; ') : value;
  return typeof text === 'string' && text.trim() && text.length <= 300 ? text.trim() : null;
}
function verifyConfig(config) {
  // profile và roomDetail là tùy chọn. Các đường dẫn còn lại bắt buộc.
  const required = ['login', 'rooms', 'bookings', 'createBooking'];
  if (!config.baseUrl) throw new AppError('CONFIG', 'Chưa cấu hình địa chỉ Backend (EXPO_PUBLIC_API_BASE_URL). Chạy npm run env:lan rồi khởi động lại Expo.');
  if (!config.contract.confirmed || !config.contract.version || required.some(key => !config.contract.paths[key])) {
    throw new AppError('CONFIG', 'Ứng dụng chưa có cấu hình hợp đồng API hợp lệ.');
  }
  if (!/^https?:\/\//.test(config.baseUrl)) throw new AppError('CONFIG', 'Base URL phải là HTTP/HTTPS hợp lệ.');
  if (Object.values(config.contract.paths).some(path => path && (!path.startsWith('/') || path.startsWith('//')))) {
    throw new AppError('CONFIG', 'Đường dẫn contract phải là đường dẫn tương đối bắt đầu bằng /.');
  }
}
function createApiClient({ config, fetchImpl = fetch, getToken = () => null, onUnauthorized = () => {}, onReachable = () => {}, onNetworkFailure = () => {} }) {
  return async function request(path, { method = 'GET', body, auth = true } = {}) {
    verifyConfig(config);
    const token = getToken();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);
    try {
      const response = await fetchImpl(`${config.baseUrl.replace(/\/$/, '')}${path}`, {
        method, signal: controller.signal,
        headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(auth && token ? { Authorization: `Bearer ${token}` } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      onReachable(response.status); // máy chủ đã trả lời HTTP (kể cả lỗi 4xx): Backend đang chạy
      const text = await response.text();
      let data;
      try { data = text ? JSON.parse(text) : null; } catch { data = null; }
      if (response.status === 401 && auth && token === getToken()) onUnauthorized();
      if (!response.ok) {
        const messages = { 401: auth ? 'Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.' : 'Email hoặc mật khẩu không đúng.', 403: 'Bạn không có quyền thực hiện thao tác này.', 404: 'Dữ liệu không còn tồn tại.', 409: 'Phòng đã có lịch trùng khoảng thời gian.', 422: 'Dữ liệu chưa hợp lệ. Vui lòng kiểm tra biểu mẫu.', 429: 'Thao tác quá nhiều lần. Vui lòng thử lại sau ít phút.', 503: 'Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.' };
        const fromServer = serverMessage(data);
        // Backend trả thông điệp tiếng Việt cho người dùng ở các lỗi nghiệp vụ (400/403/409/422/429/503): hiển thị đúng thông điệp đó.
        const message = response.status === 400 ? (fromServer || 'Yêu cầu không hợp lệ. Vui lòng kiểm tra lại thông tin.') : ([403, 409, 422, 429, 503].includes(response.status) && fromServer ? fromServer : (messages[response.status] || 'Dịch vụ đang gặp lỗi. Vui lòng thử lại sau.'));
        const error = new AppError(typeof data?.error?.code === 'string' ? data.error.code : 'HTTP_ERROR', message, response.status);
        error.serverMessage = fromServer;
        throw error;
      }
      if (data === null) throw new AppError('SCHEMA', 'Phản hồi không đúng JSON đã thống nhất.');
      return data;
    } catch (error) {
      if (error instanceof AppError) throw error;
      onNetworkFailure(error);
      throw new AppError(error.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK', method !== 'GET' && auth
        // Ghi dữ liệu (POST/PATCH) mà không nhận được phản hồi = KHÔNG biết server đã xử lý hay chưa.
        ? (method === 'POST' ? 'Chưa xác định yêu cầu đã được xử lý. Hãy xem Lịch của tôi trước khi gửi lại.' : 'Chưa xác định yêu cầu đã được xử lý. Hãy làm mới trạng thái trước khi gửi lại.')
        : 'Không kết nối được dịch vụ. Kiểm tra mạng rồi thử lại.');
    } finally { clearTimeout(timer); }
  };
}
module.exports = { AppError, verifyConfig, createApiClient };
