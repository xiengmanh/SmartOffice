import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from 'react-redux';
import { useServices } from '../services/ServicesProvider';
import { classifyError } from '../devices/commandOutcome';

// Điều khiển đèn cho một màn hình: giữ tiến trình (sending → waiting) và kết quả của từng thiết bị.
// Nguyên tắc: không báo thành công theo thao tác của người dùng; chỉ theo kết quả service trả về.
// refresh: tải lại danh sách (silent) sau khi lệnh được Backend nhận để trạng thái hiển thị lấy từ nguồn dữ liệu.
export function useDeviceControl(refresh) {
  const services = useServices();
  const store = useStore();
  const [commands, setCommands] = useState({});
  const pending = useRef(new Set()); // khóa đồng bộ: chặn bấm đúp trước khi React kịp render nút bị khóa
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const patch = useCallback((id, next) => { if (mounted.current) setCommands(previous => ({ ...previous, [id]: next === null ? undefined : { ...previous[id], ...next } })); }, []);

  // settings: { temperature } (điều hòa) | { speed } (quạt) — gửi kèm lệnh, chỉ xác nhận khi thiết bị báo lại đúng.
  const send = useCallback(async (device, desired, settings = null) => {
    const id = device.id;
    if (pending.current.has(id)) return;
    const app = store.getState().app;
    if (!app.online || app.scenario === 'offline') { patch(id, { phase: 'idle', result: { kind: 'no_network', desired } }); return; }
    pending.current.add(id);
    patch(id, { phase: 'sending', desired, settings, result: null });
    try {
      const result = await services.devices.command(device, desired, { settings, onPhase: phase => patch(id, { phase }) });
      patch(id, { phase: 'idle', result: { ...result, type: device.type } });
      await refresh?.();
    } catch (error) {
      const result = { ...classifyError(error), desired, settings, type: device.type };
      if (result.kind === 'unauthorized') services.expire();
      patch(id, { phase: 'idle', result });
    } finally { pending.current.delete(id); }
  }, [services, store, patch, refresh]);

  // Người dùng chủ động làm mới sau kết quả không xác định; chỉ xóa cảnh báo khi tải lại thành công.
  const recheck = useCallback(async id => { if ((await refresh?.()) !== false) patch(id, null); }, [refresh, patch]);
  const dismiss = useCallback(id => patch(id, null), [patch]);
  return { commands, send, recheck, dismiss };
}
