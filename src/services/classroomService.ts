import { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import { Classroom, ClassroomFormInput, CloudDrawRecord, DrawMode } from '../types/classroom';
import { MAX_SEAT_COUNT } from '../utils/seatPool';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  return Date.now();
}

function sanitizeSeatRange(minSeat: number, maxSeat: number): { minSeat: number; maxSeat: number } {
  const safeMin = Math.max(1, Math.min(999, Math.floor(minSeat)));
  const safeMax = Math.max(safeMin, Math.min(safeMin + MAX_SEAT_COUNT - 1, Math.floor(maxSeat)));
  return { minSeat: safeMin, maxSeat: safeMax };
}

function sanitizeSeatList(seats: number[], minSeat: number, maxSeat: number): number[] {
  const unique = new Set<number>();
  for (const s of seats) {
    if (Number.isInteger(s) && s >= minSeat && s <= maxSeat) {
      unique.add(s);
    }
  }
  return Array.from(unique)
    .sort((a, b) => a - b)
    .slice(0, MAX_SEAT_COUNT);
}

function sanitizeName(name: string): string {
  const trimmed = name.trim().slice(0, 60);
  return trimmed.length > 0 ? trimmed : '未命名班級';
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const safeDisplayName = (user.displayName || '老師').trim().slice(0, 100) || '老師';
  const safeEmail = (user.email || '').trim().slice(0, 200);
  const safePhoto = (user.photoURL || '').trim().slice(0, 500);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: safeDisplayName,
        email: safeEmail,
        photoURL: safePhoto,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: safeDisplayName,
        email: safeEmail,
        photoURL: safePhoto,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeClassrooms(
  uid: string,
  onData: (classrooms: Classroom[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/classrooms`;
  const q = query(collection(db, 'users', uid, 'classrooms'), where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: Classroom[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId || uid),
          name: String(data.name || '未命名班級'),
          minSeat: Number(data.minSeat || 1),
          maxSeat: Number(data.maxSeat || 30),
          excludedSeats: Array.isArray(data.excludedSeats) ? data.excludedSeats.map(Number) : [],
          absentSeats: Array.isArray(data.absentSeats) ? data.absentSeats.map(Number) : [],
          drawnSeats: Array.isArray(data.drawnSeats) ? data.drawnSeats.map(Number) : [],
          defaultMode: data.defaultMode === 'dart' ? 'dart' : 'wheel',
          noRepeat: typeof data.noRepeat === 'boolean' ? data.noRepeat : true,
          totalDrawsCount: Number(data.totalDrawsCount || 0),
          lastDrawnSeat: Number(data.lastDrawnSeat || 0),
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeDrawRecords(
  uid: string,
  onData: (records: CloudDrawRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/drawRecords`;
  const q = query(collection(db, 'users', uid, 'drawRecords'), where('ownerId', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list: CloudDrawRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId || uid),
          classroomId: String(data.classroomId || ''),
          classroomName: String(data.classroomName || '未命名班級'),
          seatNumber: Number(data.seatNumber || 0),
          mode: data.mode === 'dart' ? 'dart' : 'wheel',
          createdAtMs: toMillis(data.createdAt),
        };
      });
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createClassroom(uid: string, input: ClassroomFormInput): Promise<string> {
  const { minSeat, maxSeat } = sanitizeSeatRange(input.minSeat, input.maxSeat);
  const excludedSeats = sanitizeSeatList(input.excludedSeats, minSeat, maxSeat);
  const name = sanitizeName(input.name);
  const ref = doc(collection(db, 'users', uid, 'classrooms'));
  const path = `users/${uid}/classrooms/${ref.id}`;

  try {
    await setDoc(ref, {
      ownerId: uid,
      name,
      minSeat,
      maxSeat,
      excludedSeats,
      absentSeats: [],
      drawnSeats: [],
      defaultMode: input.defaultMode === 'dart' ? 'dart' : 'wheel',
      noRepeat: Boolean(input.noRepeat),
      totalDrawsCount: 0,
      lastDrawnSeat: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateClassroomInfo(
  uid: string,
  classroom: Classroom,
  input: ClassroomFormInput
): Promise<void> {
  const { minSeat, maxSeat } = sanitizeSeatRange(input.minSeat, input.maxSeat);
  const excludedSeats = sanitizeSeatList(input.excludedSeats, minSeat, maxSeat);
  const absentSeats = sanitizeSeatList(classroom.absentSeats, minSeat, maxSeat).filter(
    (s) => !excludedSeats.includes(s)
  );
  const drawnSeats = sanitizeSeatList(classroom.drawnSeats, minSeat, maxSeat).filter(
    (s) => !excludedSeats.includes(s)
  );

  const path = `users/${uid}/classrooms/${classroom.id}`;
  const ref = doc(db, 'users', uid, 'classrooms', classroom.id);

  try {
    await updateDoc(ref, {
      name: sanitizeName(input.name),
      minSeat,
      maxSeat,
      excludedSeats,
      absentSeats,
      drawnSeats,
      defaultMode: input.defaultMode === 'dart' ? 'dart' : 'wheel',
      noRepeat: Boolean(input.noRepeat),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordClassroomDraw(
  uid: string,
  classroom: Classroom,
  seatNumber: number,
  mode: DrawMode
): Promise<void> {
  const batch = writeBatch(db);
  const classroomRef = doc(db, 'users', uid, 'classrooms', classroom.id);
  const recordRef = doc(collection(db, 'users', uid, 'drawRecords'));

  const nextDrawnSeats = classroom.noRepeat
    ? sanitizeSeatList([...classroom.drawnSeats, seatNumber], classroom.minSeat, classroom.maxSeat)
    : classroom.drawnSeats;

  batch.update(classroomRef, {
    excludedSeats: classroom.excludedSeats,
    absentSeats: classroom.absentSeats,
    drawnSeats: nextDrawnSeats,
    defaultMode: mode,
    noRepeat: classroom.noRepeat,
    totalDrawsCount: Math.min(1000000, classroom.totalDrawsCount + 1),
    lastDrawnSeat: seatNumber,
    updatedAt: serverTimestamp(),
  });

  batch.set(recordRef, {
    ownerId: uid,
    classroomId: classroom.id,
    classroomName: sanitizeName(classroom.name),
    seatNumber,
    mode,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/classrooms/${classroom.id}`);
  }
}

export async function updateClassroomDrawPreferences(
  uid: string,
  classroom: Classroom,
  updates: {
    defaultMode?: DrawMode;
    noRepeat?: boolean;
    absentSeats?: number[];
    excludedSeats?: number[];
    drawnSeats?: number[];
  }
): Promise<void> {
  const path = `users/${uid}/classrooms/${classroom.id}`;
  const ref = doc(db, 'users', uid, 'classrooms', classroom.id);

  try {
    await updateDoc(ref, {
      excludedSeats: sanitizeSeatList(
        updates.excludedSeats ?? classroom.excludedSeats,
        classroom.minSeat,
        classroom.maxSeat
      ),
      absentSeats: sanitizeSeatList(
        updates.absentSeats ?? classroom.absentSeats,
        classroom.minSeat,
        classroom.maxSeat
      ),
      drawnSeats: sanitizeSeatList(
        updates.drawnSeats ?? classroom.drawnSeats,
        classroom.minSeat,
        classroom.maxSeat
      ),
      defaultMode: updates.defaultMode ?? classroom.defaultMode,
      noRepeat: updates.noRepeat ?? classroom.noRepeat,
      totalDrawsCount: classroom.totalDrawsCount,
      lastDrawnSeat: classroom.lastDrawnSeat,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resetClassroomRound(uid: string, classroomId: string): Promise<void> {
  const path = `users/${uid}/classrooms/${classroomId}`;
  const ref = doc(db, 'users', uid, 'classrooms', classroomId);

  try {
    await updateDoc(ref, {
      absentSeats: [],
      drawnSeats: [],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteClassroom(uid: string, classroomId: string): Promise<void> {
  const path = `users/${uid}/classrooms/${classroomId}`;
  const ref = doc(db, 'users', uid, 'classrooms', classroomId);

  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteDrawRecord(uid: string, recordId: string): Promise<void> {
  const path = `users/${uid}/drawRecords/${recordId}`;
  const ref = doc(db, 'users', uid, 'drawRecords', recordId);

  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
