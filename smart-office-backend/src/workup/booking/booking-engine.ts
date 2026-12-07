export type BookingStatus = 'CONFIRMED' | 'CANCELLED' | 'COMPLETED';
export interface BookingSlot {
  id: number; userId: number; roomId?: number | null; deskId?: number | null;
  startTime: Date; endTime: Date; status: BookingStatus;
  checkedInAt?: Date | null; checkedOutAt?: Date | null;
}
export interface BookingStore {
  findOverlapping(resource: { roomId?: number; deskId?: number }, start: Date, end: Date): Promise<BookingSlot | null>;
  save(booking: Omit<BookingSlot, 'id'>): Promise<BookingSlot>;
  findActiveForUser(userId: number, at: Date): Promise<BookingSlot | null>;
  update(id: number, patch: Partial<BookingSlot>): Promise<BookingSlot>;
}

/** Booking rules are isolated from persistence so the SDK can be used with TypeORM or another store. */
export class BookingEngine {
  constructor(private readonly store: BookingStore) {}

  async create(input: { userId: number; roomId?: number; deskId?: number; startTime: Date | string; endTime: Date | string }): Promise<BookingSlot> {
    if (!Number.isInteger(input.userId) || input.userId < 1) throw new Error('A valid userId is required');
    if (!!input.roomId === !!input.deskId) throw new Error('Choose exactly one room or desk');
    const startTime = new Date(input.startTime); const endTime = new Date(input.endTime);
    if (!Number.isFinite(startTime.getTime()) || !Number.isFinite(endTime.getTime()) || startTime >= endTime) throw new Error('Booking end time must be after a valid start time');
    const resource = input.roomId ? { roomId: input.roomId } : { deskId: input.deskId! };
    if (await this.store.findOverlapping(resource, startTime, endTime)) throw new Error('The selected time overlaps an existing booking');
    return this.store.save({ ...resource, userId: input.userId, startTime, endTime, status: 'CONFIRMED', checkedInAt: null, checkedOutAt: null });
  }

  findActiveForUser(userId: number, at = new Date()): Promise<BookingSlot | null> { return this.store.findActiveForUser(userId, at); }

  async checkIn(booking: BookingSlot, at = new Date()): Promise<BookingSlot> {
    if (booking.status !== 'CONFIRMED' || at < booking.startTime || at > booking.endTime) throw new Error('Booking is not active for check-in');
    if (booking.checkedInAt) throw new Error('Booking has already been checked in');
    return this.store.update(booking.id, { checkedInAt: at });
  }

  async checkOut(booking: BookingSlot, at = new Date()): Promise<BookingSlot> {
    if (!booking.checkedInAt || booking.checkedOutAt) throw new Error('Booking must be checked in and not already checked out');
    if (at < booking.checkedInAt) throw new Error('Check-out cannot precede check-in');
    return this.store.update(booking.id, { checkedOutAt: at, status: 'COMPLETED' });
  }
}
