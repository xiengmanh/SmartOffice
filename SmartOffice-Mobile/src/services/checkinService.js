// Dịch vụ check-in: lớp mỏng trên adapter (mock hoặc real) để flow NFC không biết nguồn dữ liệu.
module.exports = adapter => ({
  resolve: input => adapter.resolveLocation(input),
  submit: input => adapter.checkIn(input),
});
