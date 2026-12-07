const { configureStore, createSlice } = require('@reduxjs/toolkit');
// notice: thông báo hiển thị ở màn đăng nhập sau khi phiên kết thúc (hết hạn, bị khóa, đổi mật khẩu...). Không chứa dữ liệu nhạy cảm.
const auth = createSlice({ name: 'auth', initialState: { status: 'booting', user: null, notice: null }, reducers: {
  signedIn: (state, action) => { state.status = 'authenticated'; state.user = action.payload; state.notice = null; },
  // payload tùy chọn: { tone, message } giải thích vì sao phiên kết thúc.
  signedOut: (state, action) => { state.status = 'guest'; state.user = null; state.notice = action.payload?.message ? { tone: action.payload.tone || 'info', message: action.payload.message } : null; },
} });
const app = createSlice({ name: 'app', initialState: { scenario: 'normal', online: true, link: 'connecting', bookingVersion: 0 }, reducers: {
  scenarioChanged: (state, action) => { state.scenario = action.payload; },
  networkChanged: (state, action) => { state.online = action.payload; },
  // link: connecting | connected | lost | retrying | unavailable (xem services/connectivity.js). Chỉ nói về Backend, không nói về thiết bị.
  linkChanged: (state, action) => { state.link = action.payload; },
  bookingCreated: state => { state.bookingVersion++; },
}, extraReducers: builder => builder.addCase(auth.actions.signedOut, state => { state.scenario = 'normal'; state.bookingVersion = 0; }) });
const makeStore = () => configureStore({ reducer: { auth: auth.reducer, app: app.reducer } });
module.exports = { makeStore, store: makeStore(), ...auth.actions, ...app.actions };
