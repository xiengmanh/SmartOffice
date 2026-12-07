import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

@Entity('desks')
export class Desk {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'desk_code', length: 50, unique: true })
  deskCode: string;

  @Column({ length: 50, default: 'FREE' })
  status: string; // FREE, OCCUPIED
}