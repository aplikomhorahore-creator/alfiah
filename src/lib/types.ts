export type BookingStatus = 'Menunggu' | 'Diproses' | 'Disetujui' | 'Ditolak';
export type AdminRole = 'primary' | 'secondary';
export type ActiveTab = 'cal' | 'st' | 'ad';

export interface Room {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface BlockRecord {
  open: boolean;
  why?: string;
  updatedAt?: number;
  updatedBy?: string;
}

export interface BookingPublic {
  id: string;
  v: string;
  d: string;
  s: string;
  e: string;
  st: BookingStatus;
  note: string;
  ts: number;
  updatedAt: number;
}

export interface BookingDetail {
  n: string;
  o: string;
  p: string;
  k: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  createdAt: number;
}

export interface PublicStateResponse {
  today: string;
  hasPrimaryAdmin: boolean;
  rooms: Room[];
  blocks: Record<string, BlockRecord>;
  bookings: Record<string, BookingPublic>;
}

export interface AdminOverviewResponse {
  bookings: Record<string, BookingPublic>;
  details: Record<string, BookingDetail>;
  blocks: Record<string, BlockRecord>;
  rooms: Room[];
  admins: AdminUser[];
}
