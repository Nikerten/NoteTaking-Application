import React, { useEffect } from 'react';
import { View, Text, StyleSheet, StatusBar } from 'react-native';

type Props = { onFinish: () => void };

const SplashScreen = ({ onFinish }: Props) => {
  useEffect(() => {
    const timer = setTimeout(onFinish, 2500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <View style={styles.container}>
      <StatusBar backgroundColor="#6C63FF" barStyle="light-content" />
      <Text style={styles.icon}>📒</Text>
      <Text style={styles.title}>NoteKeeper</Text>
      <Text style={styles.subtitle}>Your thoughts, organised.</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1, backgroundColor: '#6C63FF',
    justifyContent: 'center', alignItems: 'center',
  },
  icon:     { fontSize: 72, marginBottom: 20 },
  title:    { fontSize: 36, fontWeight: '800', color: '#fff', letterSpacing: 1 },
  subtitle: { fontSize: 16, color: '#E0DCFF', marginTop: 10 },
});

export default SplashScreen;