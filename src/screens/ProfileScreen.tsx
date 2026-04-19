import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  Alert, ScrollView, ActivityIndicator, StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import auth from '@react-native-firebase/auth';
import {
  registerUser, loginUser, logoutUser, onAuthChange, saveUserProfile,
  syncCloudToLocal, syncLocalToCloud, fetchCloudNotes, FirebaseUser,
} from '../storage/firebaseConfig';
import {
  getNotes, getCategories, getCalendarEntries,
  upsertNote, upsertCategory, upsertCalendarEntry,
  clearAllLocalData,
} from '../storage/NoteStorage';

const ProfileScreen = () => {
  const [user,          setUser]          = useState<FirebaseUser | null>(null);
  const [mode,          setMode]          = useState<'login' | 'register'>('login');
  const [email,         setEmail]         = useState('');
  const [password,      setPassword]      = useState('');
  const [loading,       setLoading]       = useState(false);
  const [syncing,       setSyncing]       = useState(false);
  const [error,         setError]         = useState('');
  const [noteCount,     setNoteCount]     = useState(0);
  const [catCount,      setCatCount]      = useState(0);
  const [cloudCount,    setCloudCount]    = useState(0);

  useEffect(() => { const unsub = onAuthChange(u => setUser(u)); return unsub; }, []);
  useFocusEffect(useCallback(() => { refreshCounts(); }, [user]));

  const refreshCounts = async () => {
    const [notes, cats] = await Promise.all([getNotes(), getCategories()]);
    setNoteCount(notes.length); setCatCount(cats.length);
    if (user) {
      try { const cloud = await fetchCloudNotes(user.uid); setCloudCount(cloud.length); }
      catch { setCloudCount(0); }
    }
  };

  // ── Auto sync on login ────────────────────────────────────────────────────
  // Step 1: Download all cloud data and merge into local storage
  // Step 2: Ask if user wants to upload local-only items to cloud

  const performAutoSync = async (uid: string) => {
    setSyncing(true);
    try {
      const [cloudData, localNotes, localCats, localCal] = await Promise.all([
        syncCloudToLocal(uid),
        getNotes(),
        getCategories(),
        getCalendarEntries(),
      ]);

      // Merge cloud → local
      for (const note of cloudData.notes)       await upsertNote(note);
      for (const cat  of cloudData.categories)  await upsertCategory(cat);
      for (const [date, entry] of Object.entries(cloudData.calendar)) {
        await upsertCalendarEntry(date, entry);
      }

      // Find items that are local-only (not in cloud)
      const cloudNoteIds = new Set(cloudData.notes.map(n => n.id));
      const cloudCatIds  = new Set(cloudData.categories.map(c => c.id));
      const localOnlyNotes = localNotes.filter(n => !cloudNoteIds.has(n.id));
      const localOnlyCats  = localCats.filter(c => !cloudCatIds.has(c.id));
      const localOnlyCal   = Object.fromEntries(
        Object.entries(localCal).filter(([date]) => !cloudData.calendar[date])
      );

      const hasLocalOnly =
        localOnlyNotes.length > 0 ||
        localOnlyCats.length > 0  ||
        Object.keys(localOnlyCal).length > 0;

      if (hasLocalOnly) {
        Alert.alert(
          'Upload Local Data?',
          `You have local data not yet backed up:\n• ${localOnlyNotes.length} note(s)\n• ${localOnlyCats.length} categor${localOnlyCats.length === 1 ? 'y' : 'ies'}\n\nWould you like to upload them to your account?`,
          [
            { text: 'No thanks', style: 'cancel' },
            { text: 'Yes, upload', onPress: async () => {
              await syncLocalToCloud(uid, localOnlyNotes, localOnlyCats, localOnlyCal);
              await refreshCounts();
            }},
          ]
        );
      }
      await refreshCounts();
    } catch (e) {
      console.warn('Auto sync failed:', e);
    } finally {
      setSyncing(false);
    }
  };

  // ── Submit login / register ───────────────────────────────────────────────

  const handleSubmit = async () => {
    setError('');
    if (!email.trim())       { setError('Please enter your email address.'); return; }
    if (!password.trim())    { setError('Please enter your password.'); return; }
    if (password.length < 6) { setError('Password must be at least 6 characters.'); return; }

    setLoading(true);
    const result = mode === 'register'
      ? await registerUser(email.trim(), password)
      : await loginUser(email.trim(), password);

    if (!result.success) { setError(result.error); setLoading(false); return; }

    const uid = auth().currentUser?.uid;
    if (uid && mode === 'register') await saveUserProfile(uid, email.trim());

    setLoading(false);
    setEmail(''); setPassword('');

    if (uid) await performAutoSync(uid);
  };

  // ── Logout ────────────────────────────────────────────────────────────────

  const handleLogout = () => {
    Alert.alert(
      'Log Out',
      'Logging out will remove all local data from this device. Your notes are safely stored in the cloud.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Log Out', style: 'destructive', onPress: async () => {
          await clearAllLocalData(); // Wipe local data BEFORE signing out
          await logoutUser();
          setNoteCount(0); setCatCount(0); setCloudCount(0);
        }},
      ]
    );
  };

  const avatarLetter = user?.email?.charAt(0).toUpperCase() ?? '?';

  // ─────────────────────────────────────────────────────────────────────────
  // Not logged in — show login / register form
  // ─────────────────────────────────────────────────────────────────────────

  if (!user) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar backgroundColor="#0F1923" barStyle="light-content" />
        <ScrollView contentContainerStyle={styles.authScroll}>
          <Text style={styles.authIcon}>🔐</Text>
          <Text style={styles.authTitle}>{mode === 'login' ? 'Welcome back' : 'Create account'}</Text>
          <Text style={styles.authSubtitle}>
            {mode === 'login'
              ? 'Log in to sync your notes, categories and calendar to the cloud.'
              : 'Register to back up everything securely.'}
          </Text>

          {error !== '' && <View style={styles.errorBanner}><Text style={styles.errorText}>⚠ {error}</Text></View>}

          <Text style={styles.fieldLabel}>Email</Text>
          <TextInput style={styles.input} placeholder="you@example.com" placeholderTextColor="#3D4F63" value={email} onChangeText={t => { setEmail(t); setError(''); }} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />

          <Text style={styles.fieldLabel}>Password</Text>
          <TextInput style={styles.input} placeholder="Min. 6 characters" placeholderTextColor="#3D4F63" value={password} onChangeText={t => { setPassword(t); setError(''); }} secureTextEntry />

          <TouchableOpacity style={[styles.submitBtn, loading && styles.submitBtnDisabled]} onPress={handleSubmit} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>{mode === 'login' ? 'Log In' : 'Create Account'}</Text>}
          </TouchableOpacity>

          <TouchableOpacity style={styles.toggleBtn} onPress={() => { setMode(m => m === 'login' ? 'register' : 'login'); setError(''); }}>
            <Text style={styles.toggleText}>
              {mode === 'login' ? "Don't have an account? Register" : 'Already have an account? Log in'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Logged in — show profile / account info
  // ─────────────────────────────────────────────────────────────────────────

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#0F1923" barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.profileScroll}>
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarLetter}>{avatarLetter}</Text>
        </View>
        <Text style={styles.emailText}>{user.email}</Text>

        {syncing ? (
          <View style={styles.syncingRow}>
            <ActivityIndicator color="#6C63FF" size="small" />
            <Text style={styles.syncingText}>  Syncing with cloud...</Text>
          </View>
        ) : (
          <Text style={styles.syncedText}>☁️ Connected to cloud</Text>
        )}

        <View style={styles.statsRow}>
          <View style={styles.statCard}><Text style={styles.statNumber}>{noteCount}</Text><Text style={styles.statLabel}>Notes</Text></View>
          <View style={styles.statCard}><Text style={styles.statNumber}>{catCount}</Text><Text style={styles.statLabel}>Categories</Text></View>
          <View style={styles.statCard}><Text style={styles.statNumber}>{cloudCount}</Text><Text style={styles.statLabel}>In Cloud</Text></View>
        </View>

        <Text style={styles.infoText}>
          Your notes, categories and calendar are automatically synced to the cloud whenever you log in.
        </Text>

        <View style={styles.divider} />

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Text style={styles.logoutText}>Log Out</Text>
        </TouchableOpacity>
        <Text style={styles.logoutHint}>Logging out removes local data from this device. Your data remains safely in the cloud.</Text>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container:          { flex: 1, backgroundColor: '#0F1923' },
  authScroll:         { flexGrow: 1, padding: 24, justifyContent: 'center' },
  authIcon:           { fontSize: 56, textAlign: 'center', marginBottom: 16 },
  authTitle:          { fontSize: 26, fontWeight: '800', color: '#E2E8F0', textAlign: 'center', marginBottom: 6 },
  authSubtitle:       { fontSize: 14, color: '#7A8FA6', textAlign: 'center', marginBottom: 24 },
  errorBanner:        { backgroundColor: '#FF475722', borderRadius: 10, borderWidth: 1, borderColor: '#FF4757', paddingHorizontal: 12, paddingVertical: 8, marginBottom: 16 },
  errorText:          { color: '#FF6584', fontSize: 13 },
  fieldLabel:         { fontSize: 13, fontWeight: '600', color: '#7A8FA6', marginBottom: 6, marginLeft: 2 },
  input:              { backgroundColor: '#1A2533', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, color: '#E2E8F0', marginBottom: 16 },
  submitBtn:          { backgroundColor: '#6C63FF', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 4, marginBottom: 16 },
  submitBtnDisabled:  { backgroundColor: '#4A3F99' },
  submitText:         { color: '#fff', fontWeight: '700', fontSize: 16 },
  toggleBtn:          { alignItems: 'center', paddingVertical: 8 },
  toggleText:         { color: '#6C63FF', fontSize: 14 },
  profileScroll:      { flexGrow: 1, padding: 24, alignItems: 'center' },
  avatarCircle:       { width: 80, height: 80, borderRadius: 40, backgroundColor: '#6C63FF', justifyContent: 'center', alignItems: 'center', marginBottom: 12, marginTop: 16 },
  avatarLetter:       { fontSize: 36, fontWeight: '800', color: '#fff' },
  emailText:          { fontSize: 16, color: '#E2E8F0', fontWeight: '600', marginBottom: 8 },
  syncingRow:         { flexDirection: 'row', alignItems: 'center', marginBottom: 24 },
  syncingText:        { fontSize: 13, color: '#7A8FA6' },
  syncedText:         { fontSize: 13, color: '#6C63FF', marginBottom: 24 },
  statsRow:           { flexDirection: 'row', gap: 10, marginBottom: 20, width: '100%' },
  statCard:           { flex: 1, backgroundColor: '#1A2533', borderRadius: 14, padding: 16, alignItems: 'center' },
  statNumber:         { fontSize: 28, fontWeight: '800', color: '#6C63FF', marginBottom: 4 },
  statLabel:          { fontSize: 11, color: '#7A8FA6', textAlign: 'center' },
  infoText:           { fontSize: 12, color: '#3D4F63', textAlign: 'center', marginBottom: 24, paddingHorizontal: 8 },
  divider:            { width: '100%', height: 1, backgroundColor: '#1A2533', marginBottom: 24 },
  logoutBtn:          { backgroundColor: '#FF475722', borderRadius: 12, borderWidth: 1, borderColor: '#FF4757', paddingVertical: 14, alignItems: 'center', width: '100%', marginBottom: 10 },
  logoutText:         { color: '#FF6584', fontWeight: '700', fontSize: 15 },
  logoutHint:         { fontSize: 11, color: '#3D4F63', textAlign: 'center', paddingHorizontal: 8 },
});

export default ProfileScreen;