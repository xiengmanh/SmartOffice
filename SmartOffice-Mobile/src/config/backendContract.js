// Hợp đồng API với Backend Smart Office (NestJS, bản đã bổ sung phân quyền ADMIN/EMPLOYEE, quản trị đầy đủ và xác nhận thiết bị IoT).
// Chi tiết đường dẫn, DTO, mã lỗi: docs/architecture/API_CONTRACT.md. Backend thực thi phân quyền; Mobile chỉ ẩn/khóa giao diện theo vai trò.
module.exports = {
  confirmed: true,
  version: 'smart-office-api-2.0',
  paths: {
    login: '/auth/login', profile: '/auth/me', rooms: '/rooms', roomDetail: '/rooms/:id', bookings: '/bookings', createBooking: '/bookings',
    myBookings: '/bookings/me', devices: '/devices', deviceControl: '/devices/:id/control', deviceCommand: '/devices/:id/commands/:commandId',
    users: '/users', changePassword: '/auth/change-password',
    // Môi trường phòng (cảm biến DHT22 qua MQTT): giá trị mới nhất mọi phòng, và lịch sử theo phòng.
    environment: '/environment', roomEnvironment: '/environment/rooms/:roomId',
  },
  // GET /rooms trả toàn bộ phòng (không phân trang) nên đếm KPI và tìm kiếm phía client là hợp lệ.
  capabilities: {
    completeRoomsList: true, clientRoomSearch: true, bookingDetails: true,
    // deviceAck: Backend nhận phản hồi trạng thái từ thiết bị qua MQTT và lưu thành "đã xác nhận / thất bại / quá hạn" cho từng lệnh.
    // Đặt deviceControl=false để khóa điều khiển ở REAL MODE.
    deviceList: true, deviceControl: true, deviceAck: true,
    // admin: Backend thực thi phân quyền ADMIN cho người dùng, phòng, thiết bị, lịch đặt. Đặt false để khóa toàn bộ thao tác quản trị.
    admin: true,
  },
  // NFC check-in đã ra khỏi phạm vi sản phẩm; luôn tắt.
  checkIn: { confirmed: false, paths: { resolve: '', submit: '' } },
};
