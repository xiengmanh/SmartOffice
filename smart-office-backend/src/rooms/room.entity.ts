import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

export enum RoomStatus {
  AVAILABLE = 'AVAILABLE',
  BUSY = 'BUSY',
}

@Entity('rooms')
export class Room {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 100 })
  name: string;

  @Column('int')
  capacity: number;

  @Column({ type: 'varchar', length: 50, default: RoomStatus.AVAILABLE })
  status: RoomStatus;
}
