import auth, { FirebaseAuthTypes } from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';

import { Note, Category, CalendarEntry } from './NoteStorage';

export type FirebaseUser = FirebaseAuthTypes.User;

export type AuthResult = {
  success: boolean;
  error: string;
};

export const db = firestore();

const friendlyError = (code: string): string => {
  switch (code) {
    case 'auth/email-already-in-use':
      return 'This email is already registered.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please try again later.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection.';
    default:
      return 'Something went wrong. Please try again.';
  }
};

export const registerUser = async (
  email: string,
  password: string,
): Promise<AuthResult> => {
  try {
    await auth().createUserWithEmailAndPassword(email, password);
    return { success: true, error: '' };
  } catch (e: any) {
    return { success: false, error: friendlyError(e.code) };
  }
};

export const loginUser = async (
  email: string,
  password: string,
): Promise<AuthResult> => {
  try {
    await auth().signInWithEmailAndPassword(email, password);
    return { success: true, error: '' };
  } catch (e: any) {
    return { success: false, error: friendlyError(e.code) };
  }
};

export const logoutUser = async (): Promise<void> => {
  await auth().signOut();
};

export const onAuthChange = (
  cb: (user: FirebaseUser | null) => void,
): (() => void) => {
  return auth().onAuthStateChanged(cb);
};

export const uploadNote = async (
  uid: string,
  note: Note,
): Promise<void> => {
  await db
    .collection('users')
    .doc(uid)
    .collection('notes')
    .doc(note.id)
    .set(note);
};

export const deleteCloudNote = async (
  uid: string,
  noteId: string,
): Promise<void> => {
  await db
    .collection('users')
    .doc(uid)
    .collection('notes')
    .doc(noteId)
    .delete();
};

export const saveUserProfile = async (
  uid: string,
  email: string,
): Promise<void> => {
  await db.collection('users').doc(uid).set(
    {
      email,
      createdAt: Date.now(),
    },
    { merge: true },
  );
};

export const fetchCloudNotes = async (
  uid: string,
): Promise<Note[]> => {
  const snap = await db
    .collection('users')
    .doc(uid)
    .collection('notes')
    .get();

  return snap.docs.map(doc => doc.data() as Note);
};

export const uploadCategory = async (
  uid: string,
  category: Category,
): Promise<void> => {
  await db
    .collection('users')
    .doc(uid)
    .collection('categories')
    .doc(category.id)
    .set(category);
};

export const deleteCloudCategory = async (
  uid: string,
  categoryId: string,
): Promise<void> => {
  await db
    .collection('users')
    .doc(uid)
    .collection('categories')
    .doc(categoryId)
    .delete();
};

export const uploadCalendarEntry = async (
  uid: string,
  entry: CalendarEntry,
): Promise<void> => {
  await db
    .collection('users')
    .doc(uid)
    .collection('calendar')
    .doc(entry.date)
    .set(entry);
};

export const syncCloudToLocal = async (uid: string) => {
  const notesSnap = await db
    .collection('users')
    .doc(uid)
    .collection('notes')
    .get();

  const categoriesSnap = await db
    .collection('users')
    .doc(uid)
    .collection('categories')
    .get();

  const calendarSnap = await db
    .collection('users')
    .doc(uid)
    .collection('calendar')
    .get();

  const notes = notesSnap.docs.map(doc => doc.data() as Note);
  const categories = categoriesSnap.docs.map(doc => doc.data() as Category);

  const calendar: Record<string, CalendarEntry> = {};
  calendarSnap.docs.forEach(doc => {
    calendar[doc.id] = doc.data() as CalendarEntry;
  });

  return {
    notes,
    categories,
    calendar,
  };
};

export const syncLocalToCloud = async (
  uid: string,
  notes: Note[],
  categories: Category[],
  calendar: Record<string, CalendarEntry>,
): Promise<void> => {
  const batch = db.batch();

  notes.forEach(note => {
    const ref = db
      .collection('users')
      .doc(uid)
      .collection('notes')
      .doc(note.id);

    batch.set(ref, note);
  });

  categories.forEach(category => {
    const ref = db
      .collection('users')
      .doc(uid)
      .collection('categories')
      .doc(category.id);

    batch.set(ref, category);
  });

  Object.entries(calendar).forEach(([date, entry]) => {
    const ref = db
      .collection('users')
      .doc(uid)
      .collection('calendar')
      .doc(date);

    batch.set(ref, entry);
  });

  await batch.commit();
};