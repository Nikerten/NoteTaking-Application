import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── Types ────────────────────────────────────────────────────────────────────

export type Note = {
  id: string;
  title: string;
  content: string;
  locked?: boolean;
  pin?: string;
  categoryIds?: string[];
  pinned?: boolean;
  location_name?: string;
  updatedAt: string;
  createdAt: string;
};

export type Category = {
  id: string;
  name: string;
  color: string;
  createdAt: string;
};

export type CalendarEntry = {
  date: string;
  quickNote: string;
  attachedNoteIds: string[];
};

// ─── Storage keys ─────────────────────────────────────────────────────────────

const NOTES_KEY    = '@notekeeper_notes';
const CATS_KEY     = '@notekeeper_categories';
const CALENDAR_KEY = '@notekeeper_calendar';

// ─── Notes ────────────────────────────────────────────────────────────────────

export const getNotes = async (): Promise<Note[]> => {
  const raw = await AsyncStorage.getItem(NOTES_KEY);
  return raw ? JSON.parse(raw) : [];
};

export const addNote = async (
  note: Omit<Note, 'id' | 'updatedAt' | 'createdAt'>
): Promise<Note> => {
  const notes = await getNotes();
  const now   = new Date().toISOString();
  const newNote: Note = { ...note, id: Date.now().toString(), updatedAt: now, createdAt: now };
  await AsyncStorage.setItem(NOTES_KEY, JSON.stringify([newNote, ...notes]));
  return newNote;
};

// Upsert: used when merging cloud notes into local (preserves original id + timestamps)
export const upsertNote = async (note: Note): Promise<void> => {
  const notes = await getNotes();
  const idx   = notes.findIndex(n => n.id === note.id);
  let updated: Note[];
  if (idx >= 0) {
    // Keep whichever version is newer
    updated = notes.map(n =>
      n.id === note.id
        ? (new Date(note.updatedAt) > new Date(n.updatedAt) ? note : n)
        : n
    );
  } else {
    updated = [note, ...notes];
  }
  await AsyncStorage.setItem(NOTES_KEY, JSON.stringify(updated));
};

export const updateNote = async (id: string, updates: Partial<Note>): Promise<void> => {
  const notes   = await getNotes();
  const updated = notes.map(n =>
    n.id === id ? { ...n, ...updates, updatedAt: new Date().toISOString() } : n
  );
  await AsyncStorage.setItem(NOTES_KEY, JSON.stringify(updated));
};

export const deleteNote = async (id: string): Promise<void> => {
  const notes = await getNotes();
  await AsyncStorage.setItem(NOTES_KEY, JSON.stringify(notes.filter(n => n.id !== id)));
  // Remove from calendar too
  const cal     = await getCalendarEntries();
  const updated = Object.fromEntries(
    Object.entries(cal).map(([date, entry]) => [
      date,
      { ...entry, attachedNoteIds: entry.attachedNoteIds.filter(nid => nid !== id) },
    ])
  );
  await AsyncStorage.setItem(CALENDAR_KEY, JSON.stringify(updated));
};

// ─── Categories ───────────────────────────────────────────────────────────────

export const getCategories = async (): Promise<Category[]> => {
  const raw = await AsyncStorage.getItem(CATS_KEY);
  return raw ? JSON.parse(raw) : [];
};

export const addCategory = async (name: string, color: string): Promise<Category> => {
  const cats = await getCategories();
  const cat: Category = { id: Date.now().toString(), name, color, createdAt: new Date().toISOString() };
  await AsyncStorage.setItem(CATS_KEY, JSON.stringify([...cats, cat]));
  return cat;
};

export const upsertCategory = async (cat: Category): Promise<void> => {
  const cats    = await getCategories();
  const idx     = cats.findIndex(c => c.id === cat.id);
  const updated = idx >= 0 ? cats.map(c => c.id === cat.id ? cat : c) : [...cats, cat];
  await AsyncStorage.setItem(CATS_KEY, JSON.stringify(updated));
};

export const deleteCategory = async (id: string): Promise<void> => {
  const cats = await getCategories();
  await AsyncStorage.setItem(CATS_KEY, JSON.stringify(cats.filter(c => c.id !== id)));
  const notes   = await getNotes();
  const updated = notes.map(n => ({ ...n, categoryIds: (n.categoryIds ?? []).filter(cid => cid !== id) }));
  await AsyncStorage.setItem(NOTES_KEY, JSON.stringify(updated));
};

// ─── Calendar ─────────────────────────────────────────────────────────────────

export const getCalendarEntries = async (): Promise<Record<string, CalendarEntry>> => {
  const raw = await AsyncStorage.getItem(CALENDAR_KEY);
  return raw ? JSON.parse(raw) : {};
};

export const upsertCalendarEntry = async (
  date: string,
  patch: Partial<Omit<CalendarEntry, 'date'>>
): Promise<void> => {
  const all      = await getCalendarEntries();
  const existing = all[date] ?? { date, quickNote: '', attachedNoteIds: [] };
  all[date]      = { ...existing, ...patch };
  await AsyncStorage.setItem(CALENDAR_KEY, JSON.stringify(all));
};

// ─── Clear all local data (called on logout) ──────────────────────────────────

export const clearAllLocalData = async (): Promise<void> => {
  await AsyncStorage.multiRemove([NOTES_KEY, CATS_KEY, CALENDAR_KEY]);
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

export const segmentsToPlainText = (content: string): string => {
  try {
    const segs = JSON.parse(content);
    if (Array.isArray(segs)) return segs.map((s: any) => s.text).join('');
  } catch {}
  return content;
};