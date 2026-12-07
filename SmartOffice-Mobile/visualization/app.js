// Smart Office — mô hình văn phòng 3D low-poly (Three.js), dữ liệu THẬT từ Backend.
// Nguyên tắc:
//  - Hiệu ứng thiết bị CHỈ theo trạng thái thiết bị đã báo lại (reportedState/reportedSettings) — không theo lệnh vừa bấm.
//  - Điều khiển luôn đi qua Backend (PATCH /devices/:id/control, JWT + RBAC); không có đường tắt MQTT.
//  - Nhiệt độ/độ ẩm phòng là số đo DHT22 (GET /environment); khác nhiệt độ cài đặt của điều hòa.
//  - Tối ưu: không bóng đổ, không texture ảnh, chỉ render khi có thay đổi hoặc có animation (quạt quay, gió điều hòa).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

// ───────── API (qua proxy /api, token chỉ trong bộ nhớ) ─────────
let token = null; let me = null;
async function api(method, path, body) {
  const res = await fetch(`/api${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const text = await res.text(); let data = null; try { data = text ? JSON.parse(text) : null; } catch { /* không phải JSON */ }
  if (res.status === 401 && token) { logout('Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.'); }
  if (!res.ok) { const err = new Error(data?.error?.message || data?.message || `Lỗi ${res.status}`); err.status = res.status; err.code = data?.error?.code; throw err; }
  return data;
}

// ───────── DOM ─────────
const $ = id => document.getElementById(id);
const panel = $('panel'); const conn = $('conn');
const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hhmm = iso => { const d = new Date(iso); return isNaN(d) ? '--:--' : d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }); };
const TYPE = { LIGHT: 'Đèn', AC: 'Điều hòa', FAN: 'Quạt', PROJECTOR: 'Máy chiếu', SENSOR: 'Cảm biến' };
const SPEED = { LOW: 'Thấp', MEDIUM: 'Trung bình', HIGH: 'Cao' };
const SPEED_RAD = { LOW: 4, MEDIUM: 9, HIGH: 16 };   // tốc độ quay cánh quạt (rad/s) theo mức ĐÃ XÁC NHẬN

// ───────── Three.js ─────────
const stage = $('stage');
let quality = localStorage.getItem('so-quality') || 'high';
$('quality').value = quality;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const labels = new CSS2DRenderer(); labels.domElement.style.position = 'absolute'; labels.domElement.style.top = '0'; labels.domElement.style.pointerEvents = 'none';
stage.append(renderer.domElement, labels.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color('#dfe7ef');
const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 400);
camera.position.set(18, 30, 34);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.47; controls.minDistance = 8; controls.maxDistance = 90;
const hemi = new THREE.HemisphereLight('#ffffff', '#8fa3b8', 0.9); scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffffff', 0.55); sun.position.set(20, 40, 15); scene.add(sun);
let needsRender = true; const requestRender = () => { needsRender = true; };
let fly = null; // { target: Vector3, pos: Vector3 } — di chuyển camera mượt khi chọn phòng
function flyTo(center, distance) { fly = { target: center.clone(), pos: center.clone().add(new THREE.Vector3(distance * 0.45, distance * 0.85, distance * 0.75)) }; requestRender(); }
controls.addEventListener('change', requestRender);
function applyQuality() {
  renderer.setPixelRatio(quality === 'low' ? 0.75 : Math.min(window.devicePixelRatio, 1.5));
  localStorage.setItem('so-quality', quality); resize();
}
function resize() {
  const w = stage.clientWidth; const h = stage.clientHeight;
  renderer.setSize(w, h); labels.setSize(w, h); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); requestRender();
}
window.addEventListener('resize', resize);
$('quality').addEventListener('change', e => { quality = e.target.value; applyQuality(); rebuildEffects(); });

// Vật liệu dùng chung (ít draw state, không texture)
const M = {
  floor: new THREE.MeshLambertMaterial({ color: '#f7f9fb' }), floorSel: new THREE.MeshLambertMaterial({ color: '#d6efe9' }),
  wall: new THREE.MeshLambertMaterial({ color: '#ffffff' }), trim: new THREE.MeshLambertMaterial({ color: '#0F766E' }),
  glass: new THREE.MeshLambertMaterial({ color: '#9cc9e6', transparent: true, opacity: 0.55 }), wood: new THREE.MeshLambertMaterial({ color: '#b98a5e' }),
  desk: new THREE.MeshLambertMaterial({ color: '#d9dee5' }), chair: new THREE.MeshLambertMaterial({ color: '#132C46' }), dark: new THREE.MeshLambertMaterial({ color: '#334155' }),
  device: new THREE.MeshLambertMaterial({ color: '#f1f5f9' }), screenOff: new THREE.MeshLambertMaterial({ color: '#cbd5e1' }),
  screenOn: new THREE.MeshBasicMaterial({ color: '#f8fbff' }), lampOff: new THREE.MeshLambertMaterial({ color: '#e2e8f0' }), lampOn: new THREE.MeshBasicMaterial({ color: '#ffe08a' }),
  beam: new THREE.MeshBasicMaterial({ color: '#fff6cc', transparent: true, opacity: 0.18, depthWrite: false }),
  air: new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.45, depthWrite: false }),
  fanBlade: new THREE.MeshLambertMaterial({ color: '#16a34a' }), offline: new THREE.MeshLambertMaterial({ color: '#94a3b8' }),
};
const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);

// ───────── Dữ liệu ─────────
let rooms = []; let devices = []; let env = []; let bookings = [];
let selectedRoomId = null;
// CSS2DRenderer chỉ gỡ phần tử DOM của CSS2DObject khi CHÍNH object đó bị remove(); gỡ nhóm cha thì nhãn con (tên phòng, tag thiết bị)
// vẫn nằm lại trong DOM (nhãn mồ côi/trùng/phòng đã xóa). Luôn gọi hàm này trước khi gỡ một nhánh có nhãn khỏi scene.
function detachLabels(root) {
  root.traverse(node => { if (node.isCSS2DObject && node.element?.parentNode) node.element.parentNode.removeChild(node.element); });
}
const roomViews = new Map();   // roomId → { group, floor, label, lights:[], ac:[], fan:[], proj:[], origin }
const inflight = new Set(); const commandNotes = new Map();
const W = 9; const D = 7; const H = 2.6; const GAP = 1.4;

function roomOrigin(index) {
  const cols = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(rooms.length))));
  const row = Math.floor(index / cols); const col = index % cols;
  return new THREE.Vector3(col * (W + GAP) - ((cols - 1) * (W + GAP)) / 2, 0, row * (D + GAP));
}

function buildRoom(room, index) {
  const g = new THREE.Group(); const o = roomOrigin(index); g.position.copy(o);
  const floor = box(W, 0.1, D, M.floor); floor.position.y = -0.05; floor.userData.roomId = room.id; g.add(floor);
  // Tường: sau (có cửa sổ), trái/phải, trước (có cửa ra vào). Tường thấp để nhìn từ trên.
  const t = 0.12;
  const back = box(W, H, t, M.wall); back.position.set(0, H / 2, -D / 2); g.add(back);
  const win = box(W * 0.45, H * 0.45, t + 0.02, M.glass); win.position.set(-W * 0.12, H * 0.6, -D / 2); g.add(win);
  const left = box(t, H, D, M.wall); left.position.set(-W / 2, H / 2, 0); g.add(left);
  const right = box(t, H, D, M.wall); right.position.set(W / 2, H / 2, 0); g.add(right);
  const fL = box(W * 0.62, 0.9, t, M.wall); fL.position.set(-W * 0.19, 0.45, D / 2); g.add(fL);
  const fR = box(W * 0.22, 0.9, t, M.wall); fR.position.set(W * 0.39, 0.45, D / 2); g.add(fR);
  const door = box(1.2, 2.1, 0.06, M.trim); door.position.set(W * 0.2 - 0.25, 1.05, D / 2 - 0.45); door.rotation.y = 1.0; g.add(door);
  // Bàn họp + ghế (số ghế theo sức chứa, tối đa 8).
  const table = box(3.6, 0.1, 1.5, M.wood); table.position.set(-0.6, 0.75, 0.4); g.add(table);
  const legs = box(3.2, 0.7, 1.1, M.dark); legs.position.set(-0.6, 0.35, 0.4); legs.scale.set(0.15, 1, 0.15); g.add(legs);
  const seats = Math.min(8, Math.max(2, room.capacity || 4));
  for (let i = 0; i < seats; i++) {
    const side = i % 2 === 0 ? -1 : 1; const x = -0.6 - 1.4 + (Math.floor(i / 2) / Math.max(1, Math.ceil(seats / 2) - 1 || 1)) * 2.8;
    const chair = box(0.45, 0.5, 0.45, M.chair); chair.position.set(x, 0.25, 0.4 + side * 1.1); g.add(chair);
  }
  // Bàn làm việc ở góc.
  const desk = box(1.6, 0.08, 0.8, M.desk); desk.position.set(W / 2 - 1.2, 0.75, -D / 2 + 0.8); g.add(desk);
  const deskChair = box(0.45, 0.5, 0.45, M.chair); deskChair.position.set(W / 2 - 1.2, 0.25, -D / 2 + 1.6); g.add(deskChair);
  // Nhãn phòng (HTML qua CSS2D).
  const el = document.createElement('div'); el.className = 'label3d';
  const label = new CSS2DObject(el); label.position.set(0, H + 0.5, -D * 0.3); g.add(label);
  scene.add(g);
  const view = { group: g, floor, label: el, lights: [], ac: [], fan: [], proj: [], origin: o };
  roomViews.set(room.id, view);
  return view;
}

// Thiết bị trong phòng — vị trí cố định theo loại, nhiều thiết bị cùng loại xếp lệch nhau.
function buildDevices() {
  for (const view of roomViews.values()) {
    for (const list of [view.lights, view.ac, view.fan, view.proj]) for (const item of list) { detachLabels(item.root); view.group.remove(item.root); }
    view.lights = []; view.ac = []; view.fan = []; view.proj = [];
  }
  for (const d of devices) {
    const view = roomViews.get(d.roomId); if (!view) continue;
    if (d.type === 'LIGHT') {
      const i = view.lights.length; const root = new THREE.Group(); root.position.set(-2.4 + i * 2.4, H - 0.05, -0.6 + (i % 2) * 1.6);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 16), M.lampOff); root.add(lamp);
      const light = new THREE.PointLight('#ffd98a', 0, 9, 1.6); light.position.y = -0.4; root.add(light);
      view.group.add(root); view.lights.push({ d, root, lamp, light });
    } else if (d.type === 'AC') {
      const i = view.ac.length; const root = new THREE.Group(); root.position.set(2.2 - i * 2.2, H - 0.45, -D / 2 + 0.28);
      const unit = box(1.6, 0.42, 0.38, M.device); root.add(unit);
      const vent = box(1.4, 0.04, 0.02, M.dark); vent.position.set(0, -0.16, 0.2); root.add(vent);
      const airflow = new THREE.Group(); root.add(airflow);
      for (let k = 0; k < 6; k++) { const s = box(0.5, 0.02, 0.18, M.air); s.position.set(-0.55 + (k % 3) * 0.55, -0.3, 0.4 + Math.floor(k / 3) * 0.4); s.userData.phase = k * 0.35; airflow.add(s); }
      const el = document.createElement('div'); el.className = 'tag3d off'; const tag = new CSS2DObject(el); tag.position.set(0, 0.45, 0.2); root.add(tag);
      view.group.add(root); view.ac.push({ d, root, airflow, tag: el });
    } else if (d.type === 'FAN') {
      const i = view.fan.length; const root = new THREE.Group(); root.position.set(W / 2 - 1 - i * 1.3, 0, D / 2 - 1.2);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 0.08, 12), M.dark); root.add(base);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8), M.dark); pole.position.y = 0.65; root.add(pole);
      const head = new THREE.Group(); head.position.set(0, 1.35, 0.05); head.rotation.y = -0.6; root.add(head);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 10), M.dark); hub.rotation.x = Math.PI / 2; head.add(hub);
      const rotor = new THREE.Group(); head.add(rotor);
      for (let k = 0; k < 3; k++) { const b = box(0.12, 0.55, 0.02, M.fanBlade); b.position.y = 0.3; const arm = new THREE.Group(); arm.rotation.z = (k * Math.PI * 2) / 3; arm.add(b); rotor.add(arm); }
      view.group.add(root); view.fan.push({ d, root, rotor });
    } else if (d.type === 'PROJECTOR') {
      const i = view.proj.length; const root = new THREE.Group(); root.position.set(-0.6, H - 0.35, 1.8 - i * 0.6);
      const body = box(0.6, 0.22, 0.5, M.device); root.add(body);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10), M.dark); lens.rotation.z = Math.PI / 2; lens.position.set(-0.33, 0, 0); root.add(lens);
      // Màn chiếu ở tường trái; chùm sáng từ máy chiếu tới màn.
      const screen = box(0.05, 1.5, 2.6, M.screenOff); screen.position.set(-W / 2 + 0.12 - root.position.x, 1.5 - root.position.y, 0.4 - root.position.z); root.add(screen);
      const len = Math.abs(screen.position.x) - 0.35;
      const beam = new THREE.Mesh(new THREE.ConeGeometry(1.2, len, 4, 1, true), M.beam); beam.rotation.z = -Math.PI / 2; beam.rotation.x = Math.PI / 4;
      beam.position.set(-0.35 - len / 2, (screen.position.y) / 2, screen.position.z / 2); root.add(beam);
      view.group.add(root); view.proj.push({ d, root, screen, beam });
    }
  }
  rebuildEffects();
}

// Cập nhật hiệu ứng từ trạng thái ĐÃ XÁC NHẬN và chỉ khi kết nối đã được Backend xác minh (online === true).
// Offline → tô xám; chưa rõ kết nối (online === null: bằng chứng cũ/hết hạn hoặc Backend mất broker) → không hiệu ứng, nhãn "báo cuối".
const live = d => d.online === true;
let animating = false;
function rebuildEffects() {
  animating = false;
  // Gắn lại dữ liệu mới nhất (mỗi lần tải danh sách, đối tượng thiết bị là bản mới).
  const byId = new Map(devices.map(d => [d.id, d]));
  for (const view of roomViews.values()) for (const list of [view.lights, view.ac, view.fan, view.proj]) for (const item of list) item.d = byId.get(item.d.id) || item.d;
  for (const [roomId, view] of roomViews) {
    let lit = 0;
    for (const l of view.lights) {
      const on = l.d.reportedState === 'ON' && live(l.d); if (on) lit++;
      l.lamp.material = l.d.online === false ? M.offline : on ? M.lampOn : M.lampOff;
      l.light.intensity = on ? (quality === 'low' ? 18 : 26) : 0;
    }
    view.floor.material = roomId === selectedRoomId ? M.floorSel : M.floor;
    for (const a of view.ac) {
      const on = a.d.reportedState === 'ON' && live(a.d);
      a.airflow.visible = on && quality !== 'low';
      const t = a.d.reportedSettings?.temperature;
      a.tag.className = on ? 'tag3d' : 'tag3d off';
      a.tag.textContent = a.d.online === false ? 'Điều hòa offline' : !live(a.d) ? `Chưa rõ kết nối${a.d.reportedState ? ` · báo cuối ${a.d.reportedState === 'ON' ? 'BẬT' : 'TẮT'}` : ''}` : `${on ? 'BẬT' : 'TẮT'}${Number.isInteger(t) ? ` · cài ${t}°C` : ''}`;
      if (a.airflow.visible) animating = true;
    }
    for (const f of view.fan) {
      const on = f.d.reportedState === 'ON' && live(f.d);
      f.speed = on ? (SPEED_RAD[f.d.reportedSettings?.speed] || SPEED_RAD.LOW) : 0;
      if (f.speed) animating = true;
    }
    for (const p of view.proj) {
      const on = p.d.reportedState === 'ON' && live(p.d);
      p.screen.material = on ? M.screenOn : M.screenOff; p.beam.visible = on;
    }
    hemi.intensity = 0.9;
    void lit;
  }
  updateLabels(); requestRender();
}

function activeBooking(roomId, at = Date.now()) {
  return bookings.filter(b => String(b.roomId) === String(roomId) && b.status === 'CONFIRMED')
    .find(b => Date.parse(b.startTime) <= at && Date.parse(b.endTime) > at);
}
function envOf(roomId) { return env.find(e => e.roomId === roomId); }
function updateLabels() {
  for (const room of rooms) {
    const view = roomViews.get(room.id); if (!view) continue;
    const e = envOf(room.id); const b = activeBooking(room.id);
    const status = b ? `Đang họp đến ${hhmm(b.endTime)}` : room.status === 'BUSY' ? 'Đang sử dụng' : 'Đang trống';
    view.label.className = `label3d${room.id === selectedRoomId ? ' selected' : ''}`;
    view.label.innerHTML = `<b>${esc(room.name)}</b><div class="sub">${esc(status)}${e ? ` · ${e.temperature.toFixed(1)}°C ${Math.round(e.humidity)}%${e.stale ? ' (cũ)' : ''}` : ''}</div>`;
  }
}

// ───────── Bảng điều khiển ─────────
function renderPanel() {
  const room = rooms.find(r => r.id === selectedRoomId);
  if (!room) { panel.innerHTML = '<p class="muted">Chọn một phòng trong mô hình (bấm vào sàn phòng) để xem thiết bị, lịch đặt và môi trường.</p>'; return; }
  const e = envOf(room.id); const b = activeBooking(room.id);
  const upcoming = bookings.filter(x => String(x.roomId) === String(room.id) && x.status === 'CONFIRMED' && Date.parse(x.startTime) > Date.now()).sort((x, y) => Date.parse(x.startTime) - Date.parse(y.startTime))[0];
  const list = devices.filter(d => d.roomId === room.id);
  const isAdmin = me?.role === 'ADMIN';
  panel.innerHTML = `
    <div class="between"><h2>${esc(room.name)}</h2><span class="pill ${b ? 'warn' : 'ok'}">${b ? 'Đang họp' : 'Đang trống'}</span></div>
    <div class="muted small">Sức chứa ${room.capacity} người · ${b ? `lịch hiện tại ${hhmm(b.startTime)}–${hhmm(b.endTime)}` : upcoming ? `lịch tiếp theo ${new Date(upcoming.startTime).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}` : isAdmin ? 'không có lịch sắp tới' : 'lịch của bạn: không có lịch sắp tới'}</div>
    <div class="card"><div class="between"><h3>Môi trường phòng (DHT22 đo)</h3>${e ? `<span class="pill ${e.stale ? 'warn' : 'ok'}">${e.stale ? 'Dữ liệu cũ' : 'Cập nhật'} ${hhmm(e.recordedAt)}</span>` : ''}</div>
      ${e ? `<div class="tiles"><div class="tile">Nhiệt độ<b>${e.temperature.toFixed(1)} °C</b></div><div class="tile">Độ ẩm<b>${Math.round(e.humidity)} %</b></div></div>`
          : '<div class="muted small">Phòng chưa có cảm biến gửi dữ liệu. Không hiển thị số liệu giả.</div>'}
    </div>
    <h3>Thiết bị (${list.filter(d => d.type !== 'SENSOR').length})</h3>
    ${list.filter(d => d.type !== 'SENSOR').map(deviceCard).join('') || '<p class="muted small">Phòng chưa có thiết bị điều khiển.</p>'}
    <p class="muted small">Hiệu ứng trong mô hình chỉ đổi khi thiết bị đã xác nhận qua Backend. ${isAdmin ? 'Quản trị viên điều khiển được mọi thiết bị.' : 'Nhân viên chỉ điều khiển được thiết bị của phòng mình đang có lịch hiệu lực (Backend kiểm tra).'}</p>`;
}
function deviceCard(d) {
  const on = d.reportedState === 'ON'; const known = d.reportedState !== null;
  const state = d.online === false ? `<span class="pill err">Offline</span>${known ? ` <span class="pill neutral">Báo cuối: ${on ? 'bật' : 'tắt'}</span>` : ''}`
    : !live(d) ? `<span class="pill neutral">Chưa rõ kết nối</span>${known ? ` <span class="pill neutral">Báo cuối: ${on ? 'bật' : 'tắt'}</span>` : ''}`
    : !known ? '<span class="pill neutral">Chưa rõ</span>' : `<span class="pill ${on ? 'ok' : 'neutral'}">${on ? 'Đang bật' : 'Đang tắt'}</span>`;
  const busy = inflight.has(d.id); const note = commandNotes.get(d.id); const dis = busy || d.online === false ? 'disabled' : '';
  const t = d.reportedSettings?.temperature ?? d.desiredSettings?.temperature ?? 26;
  const sp = d.reportedSettings?.speed;
  const extra = d.type === 'AC'
    ? `<div class="between"><span>Nhiệt độ cài đặt: <b>${t}°C</b>${d.reportedSettings?.temperature === undefined ? ' <span class="muted small">(chưa xác nhận)</span>' : ''}</span>
        <span class="row"><button class="btn outline small" ${dis || t <= 16 ? 'disabled' : ''} data-act="temp" data-id="${d.id}" data-v="${t - 1}" aria-label="Giảm nhiệt độ">−</button>
        <button class="btn outline small" ${dis || t >= 30 ? 'disabled' : ''} data-act="temp" data-id="${d.id}" data-v="${t + 1}" aria-label="Tăng nhiệt độ">+</button></span></div>`
    : d.type === 'FAN'
      ? `<div class="row">Tốc độ: ${['LOW', 'MEDIUM', 'HIGH'].map(k => `<button class="btn ${sp === k ? 'primary' : 'outline'} small" ${dis} data-act="speed" data-id="${d.id}" data-v="${k}">${SPEED[k]}</button>`).join('')}</div>` : '';
  return `<div class="card"><div class="between"><div><b>${esc(d.name)}</b><div class="muted small">${TYPE[d.type] || d.type} · ${esc(d.deviceCode)}</div></div>${state}</div>
    ${extra}
    <div class="row"><button class="btn primary small" ${dis} data-act="power" data-id="${d.id}" data-v="ON">Bật</button><button class="btn outline small" ${dis} data-act="power" data-id="${d.id}" data-v="OFF">Tắt</button>
    ${busy ? '<span class="pill info">Đang chờ thiết bị xác nhận…</span>' : ''}</div>
    ${note ? `<div class="alert ${note.tone}">${esc(note.text)}</div>` : ''}</div>`;
}
panel.addEventListener('click', e => {
  const btn = e.target.closest('button[data-act]'); if (!btn || btn.disabled) return;
  const d = devices.find(x => x.id === Number(btn.dataset.id)); if (!d) return;
  const act = btn.dataset.act; const v = btn.dataset.v;
  if (act === 'power') sendCommand(d, { status: v });
  if (act === 'temp') sendCommand(d, { status: d.reportedState === 'OFF' ? 'OFF' : 'ON', temperature: Number(v) });
  if (act === 'speed') sendCommand(d, { status: 'ON', speed: v });
});

// Gửi lệnh qua Backend rồi dò kết quả. Không đổi hiệu ứng ở đây: hiệu ứng chỉ đổi khi dữ liệu thiết bị (reportedState) đổi.
async function sendCommand(d, body) {
  if (inflight.has(d.id)) return;
  inflight.add(d.id); commandNotes.delete(d.id); renderPanel();
  const commandId = `vis-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  try {
    await api('PATCH', `/devices/${d.id}/control`, { ...body, commandId });
    let c = null;
    for (let i = 0; i < 40; i++) { await sleep(500); c = await api('GET', `/devices/${d.id}/commands/${commandId}`); if (c.status !== 'PENDING') break; }
    const settings = c?.reportedSettings ? Object.entries(c.reportedSettings).map(([k, v]) => k === 'temperature' ? `${v}°C` : `mức ${SPEED[v] || v}`).join(', ') : '';
    commandNotes.set(d.id, c?.status === 'CONFIRMED' ? { tone: 'ok', text: `Thiết bị đã xác nhận: ${c.reportedState === 'ON' ? 'bật' : 'tắt'}${settings ? ` · ${settings}` : ''}.` }
      : c?.status === 'TIMEOUT' ? { tone: 'warn', text: 'Thiết bị không phản hồi trong thời gian cho phép (Wokwi/ESP32 chưa chạy?). Hiệu ứng giữ nguyên.' }
        : { tone: 'err', text: c?.error || 'Lệnh không thực hiện được.' });
  } catch (err) {
    commandNotes.set(d.id, { tone: 'err', text: err.status === 403 ? `Bị từ chối: ${err.message}` : err.message });
  } finally { inflight.delete(d.id); await refreshDevices(); renderPanel(); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ───────── Tải dữ liệu ─────────
async function refreshDevices() {
  try {
    const [ds, es] = await Promise.all([api('GET', '/devices'), api('GET', '/environment').catch(() => [])]);
    const sig = JSON.stringify(ds.map(d => [d.id, d.roomId, d.type, d.reportedState, d.reportedSettings, d.online]));
    const structural = JSON.stringify(ds.map(d => [d.id, d.roomId, d.type])) !== JSON.stringify(devices.map(d => [d.id, d.roomId, d.type]));
    const changed = sig !== JSON.stringify(devices.map(d => [d.id, d.roomId, d.type, d.reportedState, d.reportedSettings, d.online]));
    devices = ds; env = es;
    if (structural) buildDevices(); else if (changed) rebuildEffects(); else updateLabels();
    setConn(true);
  } catch (err) { setConn(false, err.message); }
}
async function refreshRooms() {
  const rs = await api('GET', '/rooms'); bookings = await api('GET', '/bookings').catch(() => []);
  if (JSON.stringify(rs.map(r => [r.id, r.name, r.capacity])) !== JSON.stringify(rooms.map(r => [r.id, r.name, r.capacity]))) {
    for (const v of roomViews.values()) { detachLabels(v.group); scene.remove(v.group); }
    roomViews.clear(); rooms = rs; rooms.forEach(buildRoom); buildDevices();
    const rows = Math.ceil(rooms.length / Math.min(3, Math.max(1, Math.ceil(Math.sqrt(rooms.length)))));
    const cols = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(rooms.length))));
    const span = Math.max(cols * (W + GAP), rows * (D + GAP));
    flyTo(new THREE.Vector3(0, 0, ((rows - 1) * (D + GAP)) / 2), span * 0.95);
  } else rooms = rs;
  updateLabels();
}
function setConn(ok, msg) { conn.className = `pill ${ok ? 'ok' : 'err'}`; conn.textContent = ok ? 'Đã kết nối Backend' : `Mất kết nối Backend${msg ? `: ${msg}` : ''}`; }

// ───────── Chọn phòng ─────────
const ray = new THREE.Raycaster(); const ptr = new THREE.Vector2();
renderer.domElement.addEventListener('click', e => {
  const r = renderer.domElement.getBoundingClientRect();
  ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObjects([...roomViews.values()].map(v => v.group), true)[0];
  let obj = hit?.object; while (obj && obj.parent && !roomViews.has(selectedFromGroup(obj))) obj = obj.parent;
  const id = obj ? selectedFromGroup(obj) : null;
  if (id) { selectedRoomId = id; rebuildEffects(); renderPanel(); flyTo(roomViews.get(id).origin.clone().add(new THREE.Vector3(0, 0.8, 0)), 13); }
});
function selectedFromGroup(obj) { for (const [id, v] of roomViews) if (v.group === obj) return id; return null; }

// ───────── Vòng render (chỉ khi cần) ─────────
const clock = new THREE.Clock(); let frames = 0; let fpsAt = performance.now(); let renders = 0;
function loop() {
  requestAnimationFrame(loop);
  if (document.hidden) return;
  const dt = Math.min(0.05, clock.getDelta());
  if (fly) { controls.target.lerp(fly.target, 0.12); camera.position.lerp(fly.pos, 0.12); needsRender = true; if (camera.position.distanceTo(fly.pos) < 0.05) fly = null; }
  controls.update();
  if (animating) {
    const time = clock.elapsedTime;
    for (const v of roomViews.values()) {
      for (const f of v.fan) if (f.speed) f.rotor.rotation.z -= f.speed * dt;
      for (const a of v.ac) if (a.airflow.visible) a.airflow.children.forEach(s => { const p = (time * 0.8 + s.userData.phase) % 1; s.position.y = -0.3 - p * 1.4; s.material.opacity = 0.45 * (1 - p); });
    }
    needsRender = true;
  }
  if (!needsRender) return;
  needsRender = false; renders++; frames++;
  renderer.render(scene, camera); labels.render(scene, camera);
  const now = performance.now();
  if (now - fpsAt > 1000) { $('fps').textContent = `${Math.round((frames * 1000) / (now - fpsAt))} khung/giây`; frames = 0; fpsAt = now; }
}
window.__vis = {
  stats: () => ({ renders, animating, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries }),
  // Toạ độ màn hình của tâm sàn một phòng (dùng cho kiểm thử tự động bấm chọn phòng).
  project: name => {
    const room = rooms.find(r => r.name === name); const v = room && roomViews.get(room.id); if (!v) return null;
    const p = v.origin.clone().add(new THREE.Vector3(2.5, 0, 2.2)).project(camera); const r = renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  },
};

// ───────── Đăng nhập ─────────
let timers = [];
function logout(message) {
  token = null; me = null; timers.forEach(clearInterval); timers = [];
  $('login').hidden = false; $('logout').hidden = true; $('who').textContent = ''; $('login-error').textContent = message || '';
}
$('logout').addEventListener('click', () => logout());
$('login-form').addEventListener('submit', async e => {
  e.preventDefault(); $('login-error').textContent = '';
  try {
    const r = await api('POST', '/auth/login', { email: $('email').value.trim(), password: $('password').value });
    token = r.access_token; me = r.user; $('password').value = '';
    $('login').hidden = true; $('logout').hidden = false; $('who').textContent = `${me.fullName} · ${me.role === 'ADMIN' ? 'Quản trị viên' : 'Nhân viên'}`;
    await refreshRooms(); await refreshDevices(); renderPanel();
    timers = [setInterval(refreshDevices, 2000), setInterval(() => refreshRooms().catch(() => {}), 15000), setInterval(() => { if (selectedRoomId && !inflight.size) renderPanel(); }, 2000)];
  } catch (err) { $('login-error').textContent = err.status === 401 ? 'Email hoặc mật khẩu không đúng.' : err.message; }
});

applyQuality(); loop();
