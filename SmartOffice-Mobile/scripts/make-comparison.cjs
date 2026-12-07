// Ghép ảnh "trước" (artifacts/redesign) và "sau" (artifacts/polish) thành ảnh so sánh. Dùng ảnh thật đã chụp, không dựng lại.
const { chromium } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../artifacts');
const pairs = [
  ['compare-1-rooms-chips-360', 'redesign/360x800-04-rooms.png', 'polish/360x800-04-rooms.png', 'Meeting Rooms 360×800: chip cuối bị cắt → wrap, thấy đủ bộ lọc'],
  ['compare-2-booking-validation-412', 'redesign/412x915-08-booking-success.png', 'polish/412x915-06b-booking-past-time-error.png', 'Booking 412×915: trước chấp nhận 09:00–10:30 đã qua → nay chặn tại ô giờ bắt đầu'],
  ['compare-3-booking-form-360', 'redesign/360x800-06-booking.png', 'polish/360x800-06-booking.png', 'Form Booking 360×800: giờ mặc định không còn ở quá khứ, ngày thân thiện'],
  ['compare-4-profile-412', 'redesign/412x915-10-profile.png', 'polish/412x915-10-profile.png', 'Profile 412×915: Việt hóa vai trò, khu kiểm thử thu gọn'],
];
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1000, height: 600 } });
  for (const [name, before, after, title] of pairs) {
    for (const file of [before, after]) if (!fs.existsSync(path.join(root, file))) throw new Error(`Thiếu ảnh: ${file}`);
    const url = file => `data:image/png;base64,${fs.readFileSync(path.join(root, file)).toString('base64')}`;
    await page.setContent(`<body style="margin:0;padding:24px;background:#fff;font:600 15px system-ui;color:#0B1F33"><div style="margin-bottom:14px;font-size:17px">${title}</div><div style="display:flex;gap:28px;align-items:flex-start">${[['TRƯỚC', before], ['SAU', after]].map(([label, file]) => `<div><div style="margin-bottom:8px;color:${label === 'SAU' ? '#0F766E' : '#B42318'}">${label}</div><img src="${url(file)}" style="display:block;border:1px solid #CBD5E1"></div>`).join('')}</div></body>`);
    await page.waitForLoadState('load');
    await page.screenshot({ path: path.join(root, 'polish', `${name}.png`), fullPage: true });
    console.log('OK', name);
  }
  await browser.close();
})();
