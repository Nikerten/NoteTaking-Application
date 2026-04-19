import React, { useState, useCallback } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, Alert, ScrollView,
  Modal, FlatList, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import Geolocation from '@react-native-community/geolocation';import { addNote, updateNote, getCategories, Category, Note } from '../storage/NoteStorage';
import { onAuthChange, uploadNote, FirebaseUser } from '../storage/firebaseConfig';
import { RootStackParamList } from '../navigation/AppNavigator';

type Props = NativeStackScreenProps<RootStackParamList, 'EditNote'>;

const EditNoteScreen = ({ navigation, route }: Props) => {
  const existingNote = route.params?.note;

  const [title,        setTitle]        = useState(existingNote?.title        ?? '');
  const [content,      setContent]      = useState(existingNote?.content      ?? '');
  const [locked,       setLocked]       = useState(existingNote?.locked       ?? false);
  const [pin,          setPin]          = useState(existingNote?.pin          ?? '');
  const [categoryIds,  setCategoryIds]  = useState<string[]>(existingNote?.categoryIds ?? []);
  const [categories,   setCategories]   = useState<Category[]>([]);
  const [catModal,     setCatModal]     = useState(false);
  const [saving,       setSaving]       = useState(false);
  const [locationName, setLocationName] = useState(existingNote?.location_name ?? '');
  const [currentUser,  setCurrentUser]  = useState<FirebaseUser | null>(null);

  useFocusEffect(useCallback(() => { getCategories().then(setCategories); }, []));

  React.useEffect(() => {
    const unsub = onAuthChange(u => setCurrentUser(u));
    return unsub;
  }, []);

  // ── GPS ───────────────────────────────────────────────────────────────────

const getLocationName = async (): Promise<string> => {
  return existingNote?.location_name ?? '';
};

  // ── Save ──────────────────────────────────────────────────────────────────

  const handleSave = async () => {
    if (!title.trim() && !content.trim()) {
      Alert.alert('Empty Note', 'Please add a title or some content!');
      return;
    }
    setSaving(true);
    const location_name = await getLocationName();
    setLocationName(location_name);
    const now = new Date().toISOString();
    let savedNote: Note;

    if (existingNote) {
      await updateNote(existingNote.id, { title: title.trim(), content: content.trim(), locked, pin, categoryIds, location_name });
      savedNote = { id: existingNote.id, title: title.trim(), content: content.trim(), locked, pin, categoryIds, pinned: existingNote.pinned, location_name, createdAt: existingNote.createdAt, updatedAt: now };
    } else {
      savedNote = await addNote({ title: title.trim(), content: content.trim(), locked, pin, categoryIds, location_name });
    }

    if (currentUser) { try { await uploadNote(currentUser.uid, savedNote); } catch {} }
    setSaving(false);
    navigation.goBack();
  };

  // ── Lock toggle ───────────────────────────────────────────────────────────

  const handleLockToggle = () => {
    if (locked) { setLocked(false); setPin(''); return; }
    navigation.navigate('PinPad', {
      mode: 'set',
      onPinSet: async (newPin: string) => {
        const location_name = await getLocationName();
        const now = new Date().toISOString();
        let savedNote: Note;
        if (existingNote) {
          await updateNote(existingNote.id, { locked: true, pin: newPin, categoryIds, location_name });
          savedNote = { id: existingNote.id, title: existingNote.title, content: existingNote.content, locked: true, pin: newPin, categoryIds, pinned: existingNote.pinned, location_name, createdAt: existingNote.createdAt, updatedAt: now };
        } else {
          savedNote = await addNote({ title: title.trim(), content: content.trim(), locked: true, pin: newPin, categoryIds, location_name });
        }
        if (currentUser) { try { await uploadNote(currentUser.uid, savedNote); } catch {} }
        navigation.goBack();
      },
    });
  };

  const attachedCats = categoryIds.map(id => categories.find(c => c.id === id)).filter(Boolean) as Category[];

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        {/* Top row */}
        <View style={styles.topRow}>
          <TouchableOpacity style={styles.bubble} onPress={() => navigation.goBack()}>
            <Text style={styles.backArrow}>‹</Text>
          </TouchableOpacity>
          <View style={styles.topRight}>
            <TouchableOpacity style={styles.bubble} onPress={() => setCatModal(true)}>
              <Text style={styles.bubbleIcon}>🏷</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.bubble, locked && styles.bubbleActive]} onPress={handleLockToggle}>
              <Text style={styles.bubbleIcon}>{locked ? '🔒' : '🔓'}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Title */}
        <TextInput
          style={styles.titleInput} placeholder="Note title"
          placeholderTextColor="#3D4F63" value={title}
          onChangeText={setTitle} maxLength={100}
        />

        {/* Category chips */}
        {attachedCats.length > 0 && (
          <View style={styles.catRowWrapper}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRowContent}>
              {attachedCats.map(cat => (
                <View key={cat.id} style={[styles.catChip, { backgroundColor: cat.color + '33', borderColor: cat.color }]}>
                  <Text style={[styles.catChipText, { color: cat.color }]}>{cat.name}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Location tag */}
        {locationName !== '' && (
          <View style={styles.locationRow}>
            <Text style={styles.locationText}>📍 {locationName}</Text>
          </View>
        )}

        {/* Content */}
        <View style={styles.contentBox}>
          <TextInput
            style={styles.contentInput} placeholder="Write a note..."
            placeholderTextColor="#3D4F63" value={content}
            onChangeText={setContent} multiline textAlignVertical="top"
            autoCorrect cursorColor="#6C63FF"
          />
        </View>

        {/* Save */}
        <TouchableOpacity style={[styles.saveBubble, saving && styles.saveBubbleDisabled]} onPress={handleSave} disabled={saving}>
          {saving ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.tickIcon}>✓</Text>}
        </TouchableOpacity>
      </KeyboardAvoidingView>

      {/* Category picker modal */}
      <Modal visible={catModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Attach Categories</Text>
            {categories.length === 0 ? (
              <Text style={styles.modalEmpty}>No categories yet. Create some in the Categories tab.</Text>
            ) : (
              <FlatList
                data={categories} keyExtractor={c => c.id}
                renderItem={({ item }) => {
                  const selected = categoryIds.includes(item.id);
                  return (
                    <TouchableOpacity
                      style={[styles.modalItem, selected && styles.modalItemSelected, { borderColor: item.color }]}
                      onPress={() => setCategoryIds(prev => selected ? prev.filter(id => id !== item.id) : [...prev, item.id])}
                    >
                      <View style={[styles.modalDot, { backgroundColor: item.color }]} />
                      <Text style={styles.modalItemText}>{item.name}</Text>
                      {selected && <Text style={styles.checkmark}>✓</Text>}
                    </TouchableOpacity>
                  );
                }}
              />
            )}
            <TouchableOpacity style={styles.modalClose} onPress={() => setCatModal(false)}>
              <Text style={styles.modalCloseText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  flex:               { flex: 1 },
  container:          { flex: 1, backgroundColor: '#0F1923', paddingHorizontal: 16 },
  topRow:             { paddingTop: 8, paddingBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  topRight:           { flexDirection: 'row', gap: 8 },
  bubble:             { width: 40, height: 40, borderRadius: 20, backgroundColor: '#1A2533', justifyContent: 'center', alignItems: 'center' },
  bubbleActive:       { backgroundColor: '#6C63FF' },
  backArrow:          { fontSize: 26, color: '#E2E8F0', lineHeight: 30, marginTop: -2 },
  bubbleIcon:         { fontSize: 16 },
  titleInput:         { backgroundColor: '#1A2533', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, color: '#E2E8F0', marginBottom: 10 },
  catRowWrapper:      { height: 34, marginBottom: 10 },
  catRowContent:      { alignItems: 'center', paddingRight: 8 },
  catChip:            { borderRadius: 10, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4, marginRight: 6 },
  catChipText:        { fontSize: 12, fontWeight: '600' },
  locationRow:        { marginBottom: 10, paddingHorizontal: 4 },
  locationText:       { fontSize: 12, color: '#6C63FF' },
  contentBox:         { flex: 1, backgroundColor: '#1A2533', borderRadius: 12, padding: 16, marginBottom: 16 },
  contentInput:       { flex: 1, fontSize: 15, color: '#E2E8F0', lineHeight: 22, textAlignVertical: 'top' },
  saveBubble:         { position: 'absolute', bottom: 20, right: 0, width: 52, height: 52, borderRadius: 26, backgroundColor: '#6C63FF', justifyContent: 'center', alignItems: 'center', elevation: 6 },
  saveBubbleDisabled: { backgroundColor: '#4A3F99' },
  tickIcon:           { fontSize: 24, color: '#fff', fontWeight: '700' },
  modalOverlay:       { flex: 1, backgroundColor: '#000000AA', justifyContent: 'flex-end' },
  modalBox:           { backgroundColor: '#1A2533', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, maxHeight: '70%' },
  modalTitle:         { fontSize: 18, fontWeight: '800', color: '#E2E8F0', marginBottom: 16 },
  modalEmpty:         { color: '#3D4F63', fontSize: 14, marginBottom: 20 },
  modalItem:          { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 10, borderWidth: 1, borderColor: '#2D3F52', marginBottom: 8, backgroundColor: '#0F1923' },
  modalItemSelected:  { backgroundColor: '#1E1A3A' },
  modalDot:           { width: 12, height: 12, borderRadius: 6, marginRight: 10 },
  modalItemText:      { fontSize: 15, color: '#E2E8F0', flex: 1 },
  checkmark:          { fontSize: 16, color: '#6C63FF', fontWeight: '700' },
  modalClose:         { backgroundColor: '#6C63FF', borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 12 },
  modalCloseText:     { color: '#fff', fontWeight: '700', fontSize: 15 },
});

export default EditNoteScreen;