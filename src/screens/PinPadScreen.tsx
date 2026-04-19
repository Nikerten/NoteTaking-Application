import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

type RootStackParamList = {
  PinPad: {
    mode: 'set' | 'verify';
    existingPin?: string;
    onPinSet?: (pin: string) => void;
    onSuccess?: () => void;
  };
};

type Props = NativeStackScreenProps<RootStackParamList, 'PinPad'>;

const DOTS = [0, 1, 2, 3];
const PAD = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', '⌫'],
];

const PinPadScreen = ({ navigation, route }: Props) => {
  const { mode, existingPin, onPinSet, onSuccess } = route.params;

  const [pin,     setPin]     = useState('');
  const [confirm, setConfirm] = useState('');
  const [step,    setStep]    = useState<'enter' | 'confirm'>('enter');
  const [error,   setError]   = useState('');

  const shakeAnim = useRef(new Animated.Value(0)).current;

  const shake = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10,  duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 10,  duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0,   duration: 50, useNativeDriver: true }),
    ]).start();
  };

  const handleKey = (key: string) => {
    if (key === '') return;
    setError('');

    if (key === '⌫') {
      if (mode === 'set' && step === 'confirm') {
        setConfirm(c => c.slice(0, -1));
      } else {
        setPin(p => p.slice(0, -1));
      }
      return;
    }

    // ── Verify mode ──────────────────────────────────────────
    if (mode === 'verify') {
      const next = pin + key;
      setPin(next);
      if (next.length === 4) {
        if (next === existingPin) {
          navigation.goBack();
          onSuccess?.();
        } else {
          shake();
          setError('Incorrect PIN');
          setPin('');
        }
      }
      return;
    }

    // ── Set mode ─────────────────────────────────────────────
    if (step === 'enter') {
      const next = pin + key;
      setPin(next);
      if (next.length === 4) {
        setStep('confirm');
      }
    } else {
      const next = confirm + key;
      setConfirm(next);
      if (next.length === 4) {
        if (next === pin) {
          // Pass PIN back via callback then go back
          onPinSet?.(next);
          navigation.goBack();
        } else {
          shake();
          setError('PINs do not match, try again');
          setConfirm('');
          setPin('');
          setStep('enter');
        }
      }
    }
  };

  const currentInput = mode === 'set' && step === 'confirm' ? confirm : pin;

  const subtitle =
    mode === 'verify'
      ? 'Enter your PIN to unlock'
      : step === 'enter'
      ? 'Set a 4-digit PIN for this note'
      : 'Confirm your PIN';

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar backgroundColor="#0F1923" barStyle="light-content" />

      {/* Back bubble */}
      <View style={styles.topRow}>
        <TouchableOpacity style={styles.backBubble} onPress={() => navigation.goBack()}>
          <Text style={styles.backArrow}>‹</Text>
        </TouchableOpacity>
      </View>

      {/* Title */}
      <View style={styles.titleArea}>
        <Text style={styles.title}>🔒 {mode === 'verify' ? 'Unlock Note' : 'Lock Note'}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </View>

      {/* PIN dots */}
      <Animated.View style={[styles.dotsRow, { transform: [{ translateX: shakeAnim }] }]}>
        {DOTS.map(i => (
          <View
            key={i}
            style={[styles.dot, i < currentInput.length && styles.dotFilled]}
          />
        ))}
      </Animated.View>

      {/* Error */}
      <Text style={styles.errorText}>{error || ' '}</Text>

      {/* Number pad */}
      <View style={styles.pad}>
        {PAD.map((row, ri) => (
          <View key={ri} style={styles.padRow}>
            {row.map((key, ki) => (
              <TouchableOpacity
                key={ki}
                style={[styles.key, key === '' && styles.keyEmpty]}
                onPress={() => handleKey(key)}
                disabled={key === ''}
                activeOpacity={0.7}
              >
                <Text style={[styles.keyText, key === '⌫' && styles.keyBackspace]}>
                  {key}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ))}
      </View>

    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F1923',
    paddingHorizontal: 16,
  },
  topRow: {
    paddingTop: 8,
    paddingBottom: 12,
  },
  backBubble: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1A2533',
    justifyContent: 'center',
    alignItems: 'center',
  },
  backArrow: {
    fontSize: 26,
    color: '#E2E8F0',
    lineHeight: 30,
    marginTop: -2,
  },
  titleArea: {
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 40,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#E2E8F0',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#7A8FA6',
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    marginBottom: 12,
  },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#3D4F63',
    backgroundColor: 'transparent',
  },
  dotFilled: {
    backgroundColor: '#6C63FF',
    borderColor: '#6C63FF',
  },
  errorText: {
    textAlign: 'center',
    color: '#FF6584',
    fontSize: 13,
    marginBottom: 32,
    minHeight: 20,
  },
  pad: {
    alignItems: 'center',
    gap: 12,
  },
  padRow: {
    flexDirection: 'row',
    gap: 16,
  },
  key: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#1A2533',
    justifyContent: 'center',
    alignItems: 'center',
  },
  keyEmpty: {
    backgroundColor: 'transparent',
  },
  keyText: {
    fontSize: 24,
    fontWeight: '600',
    color: '#E2E8F0',
  },
  keyBackspace: {
    fontSize: 20,
    color: '#7A8FA6',
  },
});

export default PinPadScreen;