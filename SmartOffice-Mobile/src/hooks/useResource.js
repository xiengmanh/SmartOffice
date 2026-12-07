import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import { useServices } from '../services/ServicesProvider';

// Làm mới im lặng định kỳ CHỈ khi màn hình đang được focus (danh sách thiết bị: trạng thái kết nối đổi mà không có thao tác của người dùng,
// ví dụ thiết bị mất kết nối → OFFLINE sau tối đa ~90 s do broker phát hiện). Không chồng yêu cầu: bỏ qua nhịp nếu lần làm mới trước chưa xong.
export function useAutoRefresh(refresh, ms = 8000) {
  const busy = useRef(false);
  useFocusEffect(useCallback(() => {
    const timer = setInterval(async () => {
      if (busy.current) return;
      busy.current = true;
      try { await refresh(); } finally { busy.current = false; }
    }, ms);
    return () => clearInterval(timer);
  }, [refresh, ms]));
}

export function useResource(loader, dependency = '') {
  const [resource, setResource] = useState({ loading: true, data: null, error: null, refreshError: null });
  const scenario = useSelector(state => state.app.scenario);
  const services = useServices();
  const latest = useRef(loader);
  useLayoutEffect(() => { latest.current = loader; });
  const generation = useRef(0);
  const loadedKey = useRef(null); // khóa (kịch bản + phụ thuộc) của lần tải thành công gần nhất
  // silent=true: giữ dữ liệu đang hiển thị trong lúc tải lại (không nhấp nháy skeleton); lỗi chỉ ghi vào refreshError.
  const run = useCallback(async silent => {
    const id = ++generation.current;
    if (!silent) setResource({ loading: true, data: null, error: null, refreshError: null });
    try {
      const data = await latest.current();
      if (id === generation.current) { loadedKey.current = keyRef.current; setResource({ loading: false, data, error: null, refreshError: null }); }
      return id === generation.current;
    } catch (error) {
      if (id !== generation.current) return false;
      if (error.status === 401) services.expire();
      else if (error.status === 403) services.verifySession?.(); // quyền có thể vừa bị đổi/khóa: đối chiếu phiên với Backend
      setResource(previous => (silent && previous.data ? { ...previous, refreshError: error } : { loading: false, data: null, error, refreshError: null }));
      return false;
    }
  }, [services]);
  const keyRef = useRef('');
  const reload = useCallback(() => run(false), [run]);
  const refresh = useCallback(() => run(true), [run]);
  // Quay lại màn hình (focus lại) với cùng kịch bản/phụ thuộc và đã có dữ liệu: làm mới im lặng, không xóa danh sách đang hiển thị.
  // Đổi kịch bản/phụ thuộc hoặc chưa có dữ liệu: tải đầy đủ như trước.
  useFocusEffect(useCallback(() => {
    keyRef.current = `${scenario}|${dependency}`;
    run(loadedKey.current === keyRef.current);
    return () => { generation.current++; };
  }, [run, scenario, dependency]));
  useEffect(() => () => { generation.current++; }, []);
  return { ...resource, reload, refresh };
}
