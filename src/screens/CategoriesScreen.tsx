import React, { useState, useCallback, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList,
  TextInput, Modal, Alert, StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  getCategories, addCategory, deleteCategory, getNotes,
  Category, Note, segmentsToPlainText,
} from '../storage/NoteStorage';
import { onAuthChange, uploadCategory, deleteCloudCategory, FirebaseUser } from '../storage/firebaseConfig';

const PALETTE = ['#6C63FF','#FF6584','#43C6AC','#F7BB4A','#4FC3F7','#FF8A65','#A78BFA','#34D399'];

type Props = { navigation: NativeStackNavigationProp<any> };

const CategoriesScreen = ({ navigation }: Props) => {
  const [categories,    setCategories]    = useState<Category[]>([]);
  const [notes,         setNotes]         = useState<Note[]>([]);
  const [modalVisible,  setModalVisible]  = useState(false);
  const [newName,       setNewName]       = useState('');
  const [newColor,      setNewColor]      = useState(PALETTE[0]);
  const [expandedCatId, setExpandedCatId] = useState<string | null>(null);
  const [formError,     setFormError]     = useState('');
  const [currentUser,   setCurrentUser]   = useState<FirebaseUser | null>(null);

  useEffect(() => { const unsub = onAuthChange(u => setCurrentUser(u)); return unsub; }, []);
  useFocusEffect(useCallback(() => {
    Promise.all([getCategories(), getNotes()]).then(([c, n]) => { setCategories(c); setNotes(n); });
  }, []));

  const handleAdd = async () => {
    setFormError('');
    const name = newName.trim();
    if (!name)           { setFormError('Category name cannot be empty.'); return; }
    if (name.length > 30){ setFormError('Name must be 30 characters or fewer.'); return; }
    if (categories.find(c => c.name.toLowerCase() === name.toLowerCase())) {
      setFormError(`"${name}" already exists.`); return;
    }
    const cat = await addCategory(name, newColor);
    if (currentUser) { try { await uploadCategory(currentUser.uid, cat); } catch {} }
    const [c, n] = await Promise.all([getCategories(), getNotes()]);
    setCategories(c); setNotes(n);
    setNewName(''); setNewColor(PALETTE[0]); setModalVisible(false);
  };

  const handleDelete = (id: string, name: string) => {
    Alert.alert(`Delete "${name}"?`, 'This will remove the category from all notes.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        await deleteCategory(id);
        if (currentUser) { try { await deleteCloudCategory(currentUser.uid, id); } catch {} }
        const [c, n] = await Promise.all([getCategories(), getNotes()]);
        setCategories(c); setNotes(n);
      }},
    ]);
  };

  const notesForCat = (catId: string) => notes.filter(n => (n.categoryIds ?? []).includes(catId));

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#0F1923" barStyle="light-content" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>🏷 Categories</Text>
        <TouchableOpacity style={styles.addBtn} onPress={() => setModalVisible(true)}>
          <Text style={styles.addBtnText}>+ New</Text>
        </TouchableOpacity>
      </View>

      {categories.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>📂</Text>
          <Text style={styles.emptyText}>No categories yet</Text>
          <Text style={styles.emptySub}>Tap "+ New" to create your first category.</Text>
        </View>
      ) : (
        <FlatList
          data={categories} keyExtractor={c => c.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const catNotes = notesForCat(item.id);
            const expanded = expandedCatId === item.id;
            return (
              <View style={styles.catSection}>
                <TouchableOpacity style={[styles.catRow, { borderLeftColor: item.color }]} onPress={() => setExpandedCatId(expanded ? null : item.id)} activeOpacity={0.8}>
                  <View style={[styles.colorDot, { backgroundColor: item.color }]} />
                  <Text style={styles.catName}>{item.name}</Text>
                  <Text style={[styles.catCount, { color: item.color }]}>{catNotes.length} note{catNotes.length !== 1 ? 's' : ''}</Text>
                  <Text style={styles.chevron}>{expanded ? '▲' : '▼'}</Text>
                  <TouchableOpacity style={styles.deleteBtn} onPress={() => handleDelete(item.id, item.name)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                    <Text style={styles.deleteBtnText}>✕</Text>
                  </TouchableOpacity>
                </TouchableOpacity>

                {expanded && (
                  <View style={styles.noteList}>
                    {catNotes.length === 0 ? (
                      <Text style={styles.noNotes}>No notes in this category yet.</Text>
                    ) : (
                      catNotes.map(note => (
                        <TouchableOpacity key={note.id} style={styles.noteCard}
                          onPress={() => {
                            if (note.locked) {
                              navigation.navigate('PinPad', { mode: 'verify', existingPin: note.pin, onSuccess: () => navigation.navigate('EditNote', { note }) });
                            } else { navigation.navigate('EditNote', { note }); }
                          }}
                        >
                          <Text style={styles.noteTitle} numberOfLines={1}>{note.locked ? '🔒 ' : ''}{note.title || 'Untitled'}</Text>
                          {!note.locked && <Text style={styles.notePreview} numberOfLines={1}>{segmentsToPlainText(note.content) || 'No content'}</Text>}
                          <View style={styles.noteMeta}>
                            <Text style={styles.noteDate}>{new Date(note.updatedAt).toLocaleDateString()}</Text>
                            {note.location_name ? <Text style={styles.noteLocation}>📍 {note.location_name}</Text> : null}
                          </View>
                        </TouchableOpacity>
                      ))
                    )}
                  </View>
                )}
              </View>
            );
          }}
        />
      )}

      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>New Category</Text>
            {formError !== '' && <View style={styles.errorBanner}><Text style={styles.errorText}>⚠ {formError}</Text></View>}
            <TextInput style={styles.nameInput} placeholder="Category name (e.g. Work, Studies)" placeholderTextColor="#3D4F63" value={newName} onChangeText={t => { setNewName(t); setFormError(''); }} autoFocus maxLength={30} />
            <Text style={styles.charCount}>{30 - newName.length} characters remaining</Text>
            <Text style={styles.colorLabel}>Pick a colour</Text>
            <View style={styles.palette}>
              {PALETTE.map(color => (
                <TouchableOpacity key={color} style={[styles.swatch, { backgroundColor: color }, newColor === color && styles.swatchSelected]} onPress={() => setNewColor(color)} />
              ))}
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => { setModalVisible(false); setNewName(''); setFormError(''); }}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.createBtn} onPress={handleAdd}>
                <Text style={styles.createText}>Create</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:     { flex: 1, backgroundColor: '#0F1923' },
  header:        { paddingHorizontal: 20, paddingVertical: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#1A2533' },
  headerTitle:   { fontSize: 24, fontWeight: '800', color: '#E2E8F0' },
  addBtn:        { backgroundColor: '#6C63FF', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  addBtnText:    { color: '#fff', fontWeight: '700', fontSize: 14 },
  empty:         { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  emptyIcon:     { fontSize: 60, marginBottom: 16 },
  emptyText:     { fontSize: 20, fontWeight: '700', color: '#E2E8F0', marginBottom: 8 },
  emptySub:      { fontSize: 14, color: '#3D4F63', textAlign: 'center' },
  list:          { padding: 16 },
  catSection:    { marginBottom: 12 },
  catRow:        { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1A2533', borderRadius: 12, padding: 14, borderLeftWidth: 4 },
  colorDot:      { width: 12, height: 12, borderRadius: 6, marginRight: 10 },
  catName:       { fontSize: 16, fontWeight: '700', color: '#E2E8F0', flex: 1 },
  catCount:      { fontSize: 12, fontWeight: '600', marginRight: 8 },
  chevron:       { fontSize: 12, color: '#3D4F63', marginRight: 10 },
  deleteBtn:     { padding: 4 },
  deleteBtnText: { color: '#FF6584', fontSize: 14, fontWeight: '700' },
  noteList:      { marginTop: 4, marginLeft: 16, borderLeftWidth: 1, borderLeftColor: '#2D3F52', paddingLeft: 12 },
  noNotes:       { color: '#3D4F63', fontSize: 13, paddingVertical: 10 },
  noteCard:      { backgroundColor: '#0F1923', borderRadius: 10, padding: 12, marginBottom: 8 },
  noteTitle:     { fontSize: 14, fontWeight: '700', color: '#E2E8F0', marginBottom: 2 },
  notePreview:   { fontSize: 13, color: '#7A8FA6', marginBottom: 4 },
  noteMeta:      { flexDirection: 'row', gap: 10 },
  noteDate:      { fontSize: 11, color: '#3D4F63' },
  noteLocation:  { fontSize: 11, color: '#6C63FF' },
  modalOverlay:  { flex: 1, backgroundColor: '#000000AA', justifyContent: 'flex-end' },
  modalBox:      { backgroundColor: '#1A2533', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24 },
  modalTitle:    { fontSize: 18, fontWeight: '800', color: '#E2E8F0', marginBottom: 12 },
  errorBanner:   { backgroundColor: '#FF475722', borderRadius: 10, borderWidth: 1, borderColor: '#FF4757', paddingHorizontal: 12, paddingVertical: 8, marginBottom: 10 },
  errorText:     { color: '#FF6584', fontSize: 13 },
  nameInput:     { backgroundColor: '#0F1923', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: '#E2E8F0', marginBottom: 4 },
  charCount:     { fontSize: 11, color: '#3D4F63', marginBottom: 12, marginLeft: 4 },
  colorLabel:    { fontSize: 13, color: '#7A8FA6', marginBottom: 10 },
  palette:       { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  swatch:        { width: 36, height: 36, borderRadius: 18 },
  swatchSelected:{ borderWidth: 3, borderColor: '#fff' },
  modalActions:  { flexDirection: 'row', gap: 12 },
  cancelBtn:     { flex: 1, backgroundColor: '#2D3F52', borderRadius: 12, padding: 14, alignItems: 'center' },
  cancelText:    { color: '#7A8FA6', fontWeight: '700', fontSize: 15 },
  createBtn:     { flex: 1, backgroundColor: '#6C63FF', borderRadius: 12, padding: 14, alignItems: 'center' },
  createText:    { color: '#fff', fontWeight: '700', fontSize: 15 },
});

export default CategoriesScreen;