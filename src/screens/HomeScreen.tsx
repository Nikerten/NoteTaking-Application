import React, { useState, useCallback, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TouchableWithoutFeedback,
  StatusBar, FlatList, Alert, Modal,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  getNotes, getCategories, updateNote, deleteNote,
  Note, Category, segmentsToPlainText,
} from '../storage/NoteStorage';
import { onAuthChange, uploadNote, deleteCloudNote, FirebaseUser } from '../storage/firebaseConfig';

type Props = { navigation: NativeStackNavigationProp<any> };

// ─── Context Menu ─────────────────────────────────────────────────────────────

type MenuProps = {
  note: Note; categories: Category[];
  onClose: () => void;
  onAction: (action: 'hide' | 'pin' | 'delete' | 'categorize', payload?: any) => void;
};

const ContextMenu = ({ note, categories, onClose, onAction }: MenuProps) => {
  const [showCats, setShowCats] = useState(false);
  return (
    <Modal visible transparent animationType="fade">
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={menuStyles.backdrop} />
      </TouchableWithoutFeedback>
      <View style={menuStyles.menu}>
        <Text style={menuStyles.menuTitle} numberOfLines={1}>{note.title || 'Untitled'}</Text>
        <View style={menuStyles.divider} />

        <TouchableOpacity style={menuStyles.item} onPress={() => onAction('hide')}>
          <Text style={menuStyles.icon}>{note.locked ? '🔓' : '🔒'}</Text>
          <Text style={menuStyles.label}>{note.locked ? 'Unhide' : 'Hide'}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={menuStyles.item} onPress={() => setShowCats(s => !s)}>
          <Text style={menuStyles.icon}>🏷</Text>
          <Text style={menuStyles.label}>Categorize</Text>
          <Text style={menuStyles.chevron}>{showCats ? '▲' : '▼'}</Text>
        </TouchableOpacity>

        {showCats && (
          <View style={menuStyles.catList}>
            {categories.length === 0 ? (
              <Text style={menuStyles.noCats}>No categories yet.</Text>
            ) : (
              categories.map(cat => {
                const attached = (note.categoryIds ?? []).includes(cat.id);
                return (
                  <TouchableOpacity key={cat.id} style={menuStyles.catItem} onPress={() => onAction('categorize', cat.id)}>
                    <View style={[menuStyles.catDot, { backgroundColor: cat.color }]} />
                    <Text style={menuStyles.catName}>{cat.name}</Text>
                    {attached && <Text style={menuStyles.catCheck}>✓</Text>}
                  </TouchableOpacity>
                );
              })
            )}
          </View>
        )}

        <TouchableOpacity style={menuStyles.item} onPress={() => onAction('pin')}>
          <Text style={menuStyles.icon}>{note.pinned ? '📌' : '📍'}</Text>
          <Text style={menuStyles.label}>{note.pinned ? 'Unpin' : 'Pin'}</Text>
        </TouchableOpacity>

        <View style={menuStyles.divider} />

        <TouchableOpacity style={menuStyles.item} onPress={() => onAction('delete')}>
          <Text style={menuStyles.icon}>🗑</Text>
          <Text style={[menuStyles.label, { color: '#FF6584' }]}>Delete</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
};

const menuStyles = StyleSheet.create({
  backdrop:  { ...StyleSheet.absoluteFillObject, backgroundColor: '#000000BB' },
  menu:      { position: 'absolute', right: 20, top: '30%', width: 220, backgroundColor: '#1A2533', borderRadius: 16, paddingVertical: 8, elevation: 10 },
  menuTitle: { fontSize: 13, fontWeight: '700', color: '#7A8FA6', paddingHorizontal: 16, paddingVertical: 8 },
  divider:   { height: 1, backgroundColor: '#2D3F52', marginVertical: 4 },
  item:      { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  icon:      { fontSize: 18, width: 24, textAlign: 'center' },
  label:     { fontSize: 15, color: '#E2E8F0', flex: 1 },
  chevron:   { fontSize: 11, color: '#3D4F63' },
  catList:   { marginLeft: 52, marginRight: 16, marginBottom: 4, backgroundColor: '#0F1923', borderRadius: 10, overflow: 'hidden' },
  catItem:   { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  catDot:    { width: 10, height: 10, borderRadius: 5 },
  catName:   { fontSize: 13, color: '#E2E8F0', flex: 1 },
  catCheck:  { fontSize: 13, color: '#6C63FF', fontWeight: '700' },
  noCats:    { fontSize: 12, color: '#3D4F63', padding: 10 },
});

// ─── Note Card ────────────────────────────────────────────────────────────────

type CardProps = { item: Note; categories: Category[]; onPress: () => void; onLongPress: () => void };

const NoteCard = ({ item, categories, onPress, onLongPress }: CardProps) => {
  const noteCats = (item.categoryIds ?? []).map(id => categories.find(c => c.id === id)).filter(Boolean) as Category[];
  return (
    <TouchableOpacity
      style={[cardStyles.card, item.pinned && cardStyles.cardPinned]}
      onPress={onPress} onLongPress={onLongPress} delayLongPress={350} activeOpacity={0.8}
    >
      {item.pinned && <Text style={cardStyles.pinBadge}>📌</Text>}
      <View style={cardStyles.header}>
        <Text style={cardStyles.title} numberOfLines={1}>{item.title || 'Untitled'}</Text>
        {item.locked && <Text style={cardStyles.lock}>🔒</Text>}
      </View>
      {item.locked ? (
        <Text style={cardStyles.lockedContent}>•••••••••••••</Text>
      ) : (
        <Text style={cardStyles.content} numberOfLines={2}>{segmentsToPlainText(item.content) || 'No content'}</Text>
      )}
      <View style={cardStyles.footer}>
        <View>
          <Text style={cardStyles.date}>{new Date(item.updatedAt).toLocaleDateString()}</Text>
          {item.location_name ? <Text style={cardStyles.location}>📍 {item.location_name}</Text> : null}
        </View>
        {noteCats.length > 0 && (
          <View style={cardStyles.cats}>
            {noteCats.map(cat => (
              <View key={cat.id} style={[cardStyles.catBadge, { backgroundColor: cat.color + '33', borderColor: cat.color }]}>
                <Text style={[cardStyles.catText, { color: cat.color }]}>{cat.name}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
};

const cardStyles = StyleSheet.create({
  card:          { backgroundColor: '#1A2533', borderRadius: 14, padding: 16, marginBottom: 12, elevation: 2 },
  cardPinned:    { borderWidth: 1, borderColor: '#6C63FF55', backgroundColor: '#1E1A3A' },
  pinBadge:      { position: 'absolute', top: 10, right: 12, fontSize: 13 },
  header:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, paddingRight: 20 },
  title:         { fontSize: 16, fontWeight: '700', color: '#E2E8F0', flex: 1 },
  lock:          { fontSize: 14, marginLeft: 8 },
  content:       { fontSize: 14, color: '#7A8FA6', lineHeight: 20, marginBottom: 8 },
  lockedContent: { fontSize: 14, color: '#3D4F63', letterSpacing: 3, marginBottom: 8 },
  footer:        { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  date:          { fontSize: 11, color: '#3D4F63' },
  location:      { fontSize: 11, color: '#6C63FF', marginTop: 2 },
  cats:          { flexDirection: 'row', gap: 4, flexWrap: 'wrap' },
  catBadge:      { borderRadius: 8, borderWidth: 1, paddingHorizontal: 7, paddingVertical: 2 },
  catText:       { fontSize: 10, fontWeight: '600' },
});

// ─── HomeScreen ───────────────────────────────────────────────────────────────

const HomeScreen = ({ navigation }: Props) => {
  const [notes,       setNotes]       = useState<Note[]>([]);
  const [categories,  setCategories]  = useState<Category[]>([]);
  const [menuNote,    setMenuNote]    = useState<Note | null>(null);
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);

  useEffect(() => { const unsub = onAuthChange(u => setCurrentUser(u)); return unsub; }, []);
  useFocusEffect(useCallback(() => { reload(); }, []));

  const reload = async () => {
    const [n, c] = await Promise.all([getNotes(), getCategories()]);
    setNotes(n); setCategories(c);
  };

  const cloudSync = async (note: Note) => {
    if (currentUser) { try { await uploadNote(currentUser.uid, note); } catch {} }
  };

  const handleNotePress = (item: Note) => {
    if (!item.locked) { navigation.navigate('EditNote', { note: item }); return; }
    navigation.navigate('PinPad', {
      mode: 'verify', existingPin: item.pin,
      onSuccess: () => navigation.navigate('EditNote', { note: item }),
    });
  };

  const handleAction = async (action: 'hide' | 'pin' | 'delete' | 'categorize', payload?: any) => {
    if (!menuNote) return;

    if (action === 'delete') {
      setMenuNote(null);
      Alert.alert('Delete Note', `Delete "${menuNote.title || 'Untitled'}"? This cannot be undone.`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: async () => {
          await deleteNote(menuNote.id);
          if (currentUser) { try { await deleteCloudNote(currentUser.uid, menuNote.id); } catch {} }
          reload();
        }},
      ]);
      return;
    }

    if (action === 'hide') {
      setMenuNote(null);
      if (menuNote.locked) {
        navigation.navigate('PinPad', {
          mode: 'verify', existingPin: menuNote.pin,
          onSuccess: async () => { await updateNote(menuNote.id, { locked: false, pin: '' }); reload(); },
        });
      } else {
        navigation.navigate('PinPad', {
          mode: 'set',
          onPinSet: async (newPin: string) => { await updateNote(menuNote.id, { locked: true, pin: newPin }); reload(); },
        });
      }
      return;
    }

    if (action === 'pin') {
      const updated = { ...menuNote, pinned: !menuNote.pinned };
      await updateNote(menuNote.id, { pinned: updated.pinned });
      await cloudSync(updated);
      setMenuNote(updated); reload();
    }

    if (action === 'categorize') {
      const catId   = payload as string;
      const current = menuNote.categoryIds ?? [];
      const next    = current.includes(catId) ? current.filter(id => id !== catId) : [...current, catId];
      const updated = { ...menuNote, categoryIds: next };
      await updateNote(menuNote.id, { categoryIds: next });
      await cloudSync(updated);
      setMenuNote(updated); reload();
    }
  };

  const sortedNotes = [...notes.filter(n => n.pinned), ...notes.filter(n => !n.pinned)];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#0F1923" barStyle="light-content" />
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>📒 My Notes</Text>
          {currentUser && <Text style={styles.cloudBadge}>☁️ Synced to cloud</Text>}
        </View>
        <Text style={styles.headerCount}>{notes.length} notes</Text>
      </View>

      {sortedNotes.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>📝</Text>
          <Text style={styles.emptyText}>No notes yet!</Text>
          <Text style={styles.emptySub}>Tap + to create your first note.</Text>
        </View>
      ) : (
        <FlatList
          data={sortedNotes} keyExtractor={item => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <NoteCard item={item} categories={categories}
              onPress={() => handleNotePress(item)}
              onLongPress={() => setMenuNote(item)}
            />
          )}
        />
      )}

      <TouchableOpacity style={styles.fab} onPress={() => navigation.navigate('EditNote')}>
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

      {menuNote && (
        <ContextMenu note={menuNote} categories={categories}
          onClose={() => setMenuNote(null)} onAction={handleAction}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: '#0F1923' },
  header:      { paddingHorizontal: 20, paddingVertical: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#1A2533' },
  headerTitle: { fontSize: 24, fontWeight: '800', color: '#E2E8F0' },
  cloudBadge:  { fontSize: 11, color: '#6C63FF', marginTop: 2 },
  headerCount: { fontSize: 14, color: '#3D4F63' },
  empty:       { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  emptyIcon:   { fontSize: 60, marginBottom: 16 },
  emptyText:   { fontSize: 20, fontWeight: '700', color: '#E2E8F0', marginBottom: 8 },
  emptySub:    { fontSize: 14, color: '#3D4F63', textAlign: 'center' },
  fab:         { position: 'absolute', bottom: 24, right: 24, width: 56, height: 56, borderRadius: 28, backgroundColor: '#6C63FF', justifyContent: 'center', alignItems: 'center', elevation: 6 },
  fabText:     { fontSize: 32, color: '#fff', lineHeight: 36 },
  list:        { padding: 16 },
});

export default HomeScreen;