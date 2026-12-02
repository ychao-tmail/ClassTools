export type DrawMode = 'wheel' | 'dart';

export interface Classroom {
  id: string;
  ownerId: string;
  name: string;
  minSeat: number;
  maxSeat: number;
  excludedSeats: number[];
  absentSeats: number[];
  drawnSeats: number[];
  defaultMode: DrawMode;
  noRepeat: boolean;
  totalDrawsCount: number;
  lastDrawnSeat: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface ClassroomFormInput {
  name: string;
  minSeat: number;
  maxSeat: number;
  excludedSeats: number[];
  defaultMode: DrawMode;
  noRepeat: boolean;
}

export interface CloudDrawRecord {
  id: string;
  ownerId: string;
  classroomId: string;
  classroomName: string;
  seatNumber: number;
  mode: DrawMode;
  createdAtMs: number;
}
