import React, { useState, useCallback, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList,
  TextInput, Modal, ScrollView, StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  getCalendarEntries, upsertCalendarEntry, getNotes,
  Note, CalendarEntry, segmentsToPlainText,
} from '../storage/NoteStorage';
import { onAuthChange, uploadCalendarEntry, FirebaseUser } from '../storage/firebaseConfig';

type Props = { navigation: NativeStackNavigationProp<any> };

const pad    = (n: number) => String(n).padStart(2, '0');
const toKey  = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DAYS   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

const buildGrid = (year: number, month: number): (number | null)[] => {
  const firstDay    = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const grid: (number | null)[] = Array(firstDay).fill(null);
  for (let d = 1; d <= daysInMonth; d++) grid.push(d);
  while (grid.length % 7 !== 0) grid.push(null);
  return grid;
};

const CalendarScreen = ({ navigation }: Props) => {
  const today = new Date();
  const [year,    setYear]    = useState(today.getFullYear());
  const [month,   setMonth]   = useState(today.getMonth());
  const [entries, setEntries] = useState<Record<string, CalendarEntry>>({});
  const [notes,   setNotes]   = useState<Note[]>([]);
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);

  const [selectedDay,       setSelectedDay]       = useState<number | null>(null);
  const [modalVisible,      setModalVisible]      = useState(false);
  const [quickNote,         setQuickNote]         = useState('');
  const [notePickerVisible, setNotePickerVisible] = useState(false);

  useEffect(() => { const unsub = onAuthChange(u => setCurrentUser(u)); return unsub; }, []);
  useFocusEffect(useCallback(() => { reload(); }, []));

  const reload = async () => {
    const [e, n] = await Promise.all([getCalendarEntries(), getNotes()]);
    setEntries(e); setNotes(n);
  };

  const prevMonth = () => { if (month === 0) { setYear(y => y - 1); setMonth(11); } else setMonth(m => m - 1); };
  const nextMonth = () => { if (month === 11) { setYear(y => y + 1); setMonth(0); } else setMonth(m => m + 1); };

  const openDay = (day: number) => {
    const key = toKey(year, month, day);
    setSelectedDay(day); setQuickNote(entries[key]?.quickNote ?? ''); setModalVisible(true);
  };

  const selectedKey   = selectedDay ? toKey(year, month, selectedDay) : '';
  const selectedEntry = entries[selectedKey];
  const attachedNotes = (selectedEntry?.attachedNoteIds ?? []).map(id => notes.find(n => n.id === id)).filter(Boolean) as Note[];

  const saveEntry = async (patch: Partial<Omit<CalendarEntry, 'date'>>) => {
    await upsertCalendarEntry(selectedKey, patch);
    const updated = await getCalendarEntries();
    setEntries(updated);
    if (currentUser && updated[selectedKey]) {
      try { await uploadCalendarEntry(currentUser.uid, updated[selectedKey]); } catch {}
    }
  };

  const handleToggleNote = async (noteId: string) => {
    const current = selectedEntry?.attachedNoteIds ?? [];
    const next = current.includes(noteId) ? current.filter(id => id !== noteId) : [...current, noteId];
    await saveEntry({ attachedNoteIds: next });
  };

  const grid     = buildGrid(year, month);
  const todayKey = toKey(today.getFullYear(), today.getMonth(), today.getDate());
  const hasActivity = (day: number) => { const e = entries[toKey(year, month, day)]; return e && (e.quickNote || (e.attachedNoteIds ?? []).length > 0); };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#0F1923" barStyle="light-content" />
      <View style={styles.header}><Text style={styles.headerTitle}>📅 Calendar</Text></View>

      <View style={styles.monthNav}>
        <TouchableOpacity style={styles.navBtn} onPress={prevMonth}><Text style={styles.navArrow}>‹</Text></TouchableOpacity>
        <Text style={styles.monthLabel}>{MONTHS[month]} {year}</Text>
        <TouchableOpacity style={styles.navBtn} onPress={nextMonth}><Text style={styles.navArrow}>›</Text></TouchableOpacity>
      </View>

      <View style={styles.dayNames}>{DAYS.map(d => <Text key={d} style={styles.dayName}>{d}</Text>)}</View>

      <View style={styles.grid}>
        {grid.map((day, idx) => {
          if (!day) return <View key={`e-${idx}`} style={styles.cell} />;
          const key = toKey(year, month, day); const isToday = key === todayKey; const active = hasActivity(day);
          return (
            <TouchableOpacity key={key} style={[styles.cell, isToday && styles.cellToday]} onPress={() => openDay(day)}>
              <Text style={[styles.dayNum, isToday && styles.dayNumToday]}>{day}</Text>
              {active && <View style={[styles.dot, isToday && styles.dotToday]} />}
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.sectionLabel}>This month's entries</Text>
      <FlatList
        data={Object.entries(entries).filter(([k]) => k.startsWith(`${year}-${pad(month + 1)}`)).sort(([a], [b]) => a.localeCompare(b))}
        keyExtractor={([k]) => k} contentContainerStyle={styles.summaryList}
        ListEmptyComponent={<Text style={styles.noEntries}>No entries this month. Tap a day to add one.</Text>}
        renderItem={({ item: [key, entry] }) => {
          const dayNum    = parseInt(key.split('-')[2], 10);
          const dayOfWeek = new Date(key).toLocaleDateString('en-US', { weekday: 'short' });
          return (
            <TouchableOpacity style={styles.entryCard} onPress={() => openDay(dayNum)}>
              <View style={styles.entryDateBlock}><Text style={styles.entryDay}>{dayNum}</Text><Text style={styles.entryDow}>{dayOfWeek}</Text></View>
              <View style={styles.entryInfo}>
                {entry.quickNote ? <Text style={styles.entryQuick} numberOfLines={1}>📝 {entry.quickNote}</Text> : null}
                {(entry.attachedNoteIds ?? []).length > 0 && <Text style={styles.entryAttached}>📎 {entry.attachedNoteIds!.length} note{entry.attachedNoteIds!.length > 1 ? 's' : ''} attached</Text>}
              </View>
            </TouchableOpacity>
          );
        }}
      />

      {/* Day detail modal */}
      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <ScrollView>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{selectedDay && `${MONTHS[month]} ${selectedDay}, ${year}`}</Text>
                <TouchableOpacity onPress={() => setModalVisible(false)}><Text style={styles.modalCloseX}>✕</Text></TouchableOpacity>
              </View>
              <Text style={styles.sectionLabel2}>Quick Note</Text>
              <TextInput style={styles.quickInput} placeholder="Jot something down..." placeholderTextColor="#3D4F63" value={quickNote} onChangeText={setQuickNote} multiline />
              <View style={styles.attachedHeader}>
                <Text style={styles.sectionLabel2}>Attached Notes</Text>
                <TouchableOpacity style={styles.attachBtn} onPress={() => setNotePickerVisible(true)}><Text style={styles.attachBtnText}>+ Attach</Text></TouchableOpacity>
              </View>
              {attachedNotes.length === 0 ? (
                <Text style={styles.noAttached}>No notes attached to this day.</Text>
              ) : (
                attachedNotes.map(note => (
                  <TouchableOpacity key={note.id} style={styles.attachedCard}
                    onPress={() => {
                      setModalVisible(false);
                      if (note.locked) { navigation.navigate('PinPad', { mode: 'verify', existingPin: note.pin, onSuccess: () => navigation.navigate('EditNote', { note }) }); }
                      else { navigation.navigate('EditNote', { note }); }
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.attachedTitle} numberOfLines={1}>{note.locked ? '🔒 ' : ''}{note.title || 'Untitled'}</Text>
                      {!note.locked && <Text style={styles.attachedPreview} numberOfLines={1}>{segmentsToPlainText(note.content)}</Text>}
                    </View>
                    <TouchableOpacity onPress={() => handleToggleNote(note.id)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                      <Text style={styles.detachText}>✕</Text>
                    </TouchableOpacity>
                  </TouchableOpacity>
                ))
              )}
              <TouchableOpacity style={styles.saveBtn} onPress={async () => { await saveEntry({ quickNote: quickNote.trim() }); setModalVisible(false); }}>
                <Text style={styles.saveBtnText}>Save & Close</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Note picker modal */}
      <Modal visible={notePickerVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { maxHeight: '60%' }]}>
            <Text style={styles.modalTitle}>Attach a Note</Text>
            <FlatList
              data={notes} keyExtractor={n => n.id}
              ListEmptyComponent={<Text style={styles.noAttached}>No notes available.</Text>}
              renderItem={({ item }) => {
                const attached = (selectedEntry?.attachedNoteIds ?? []).includes(item.id);
                return (
                  <TouchableOpacity style={[styles.pickerItem, attached && styles.pickerItemSelected]} onPress={() => handleToggleNote(item.id)}>
                    <Text style={styles.pickerTitle} numberOfLines={1}>{item.locked ? '🔒 ' : ''}{item.title || 'Untitled'}</Text>
                    {attached && <Text style={styles.checkmark}>✓</Text>}
                  </TouchableOpacity>
                );
              }}
            />
            <TouchableOpacity style={styles.saveBtn} onPress={() => setNotePickerVisible(false)}><Text style={styles.saveBtnText}>Done</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:         { flex: 1, backgroundColor: '#0F1923' },
  header:            { paddingHorizontal: 20, paddingVertical: 20, borderBottomWidth: 1, borderBottomColor: '#1A2533' },
  headerTitle:       { fontSize: 24, fontWeight: '800', color: '#E2E8F0' },
  monthNav:          { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12 },
  navBtn:            { width: 36, height: 36, borderRadius: 18, backgroundColor: '#1A2533', justifyContent: 'center', alignItems: 'center' },
  navArrow:          { fontSize: 22, color: '#E2E8F0' },
  monthLabel:        { fontSize: 17, fontWeight: '700', color: '#E2E8F0' },
  dayNames:          { flexDirection: 'row', paddingHorizontal: 12, marginBottom: 4 },
  dayName:           { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', color: '#3D4F63' },
  grid:              { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, marginBottom: 12 },
  cell:              { width: `${100 / 7}%`, height: 44, justifyContent: 'center', alignItems: 'center' },
  cellToday:         { backgroundColor: '#6C63FF33', borderRadius: 22 },
  dayNum:            { fontSize: 14, color: '#E2E8F0' },
  dayNumToday:       { color: '#6C63FF', fontWeight: '800' },
  dot:               { width: 4, height: 4, borderRadius: 2, backgroundColor: '#6C63FF', marginTop: 2 },
  dotToday:          { backgroundColor: '#fff' },
  sectionLabel:      { paddingHorizontal: 20, paddingBottom: 8, fontSize: 13, fontWeight: '600', color: '#3D4F63', letterSpacing: 0.5 },
  summaryList:       { paddingHorizontal: 16, paddingBottom: 80 },
  noEntries:         { color: '#3D4F63', fontSize: 14, textAlign: 'center', marginTop: 16 },
  entryCard:         { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1A2533', borderRadius: 12, padding: 12, marginBottom: 8 },
  entryDateBlock:    { width: 44, alignItems: 'center', marginRight: 12 },
  entryDay:          { fontSize: 20, fontWeight: '800', color: '#6C63FF' },
  entryDow:          { fontSize: 11, color: '#3D4F63' },
  entryInfo:         { flex: 1 },
  entryQuick:        { fontSize: 13, color: '#E2E8F0', marginBottom: 2 },
  entryAttached:     { fontSize: 12, color: '#7A8FA6' },
  modalOverlay:      { flex: 1, backgroundColor: '#000000BB', justifyContent: 'flex-end' },
  modalBox:          { backgroundColor: '#1A2533', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, maxHeight: '85%' },
  modalHeader:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle:        { fontSize: 17, fontWeight: '800', color: '#E2E8F0' },
  modalCloseX:       { fontSize: 18, color: '#7A8FA6' },
  sectionLabel2:     { fontSize: 13, fontWeight: '600', color: '#3D4F63', marginBottom: 8, letterSpacing: 0.5 },
  quickInput:        { backgroundColor: '#0F1923', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: '#E2E8F0', marginBottom: 16, minHeight: 80, textAlignVertical: 'top' },
  attachedHeader:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  attachBtn:         { backgroundColor: '#6C63FF33', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12 },
  attachBtnText:     { color: '#6C63FF', fontWeight: '700', fontSize: 13 },
  noAttached:        { color: '#3D4F63', fontSize: 13, marginBottom: 16 },
  attachedCard:      { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0F1923', borderRadius: 10, padding: 12, marginBottom: 8 },
  attachedTitle:     { fontSize: 14, fontWeight: '700', color: '#E2E8F0' },
  attachedPreview:   { fontSize: 12, color: '#7A8FA6', marginTop: 2 },
  detachText:        { color: '#FF6584', fontSize: 16, fontWeight: '700', marginLeft: 8 },
  saveBtn:           { backgroundColor: '#6C63FF', borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 16 },
  saveBtnText:       { color: '#fff', fontWeight: '700', fontSize: 15 },
  pickerItem:        { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 10, backgroundColor: '#0F1923', marginBottom: 8 },
  pickerItemSelected:{ backgroundColor: '#1E1A3A' },
  pickerTitle:       { flex: 1, fontSize: 14, color: '#E2E8F0' },
  checkmark:         { fontSize: 16, color: '#6C63FF', fontWeight: '700' },
});

export default CalendarScreen;