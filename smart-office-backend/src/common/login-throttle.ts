import { Injectable } from '@nestjs/common';

/** Giới hạn đăng nhập sai theo khóa (email+IP) trong cửa sổ thời gian; lưu trong bộ nhớ của tiến trình. */
@Injectable()
export class LoginThrottle {
  private attempts = new Map<string, number[]>();

  isBlocked(key: string, max: number, windowMs: number, now = Date.now()): boolean {
    return this.recent(key, windowMs, now).length >= max;
  }
  fail(key: string, windowMs: number, now = Date.now()): void {
    this.attempts.set(key, [...this.recent(key, windowMs, now), now]);
  }
  reset(key: string): void {
    this.attempts.delete(key);
  }
  private recent(key: string, windowMs: number, now: number): number[] {
    const list = (this.attempts.get(key) ?? []).filter((time) => now - time < windowMs);
    if (list.length) this.attempts.set(key, list);
    else this.attempts.delete(key);
    return list;
  }
}
