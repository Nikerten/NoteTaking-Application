import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text, View, StyleSheet } from 'react-native';

import HomeScreen       from '../screens/HomeScreen';
import EditNoteScreen   from '../screens/EditNoteScreen';
import PinPadScreen     from '../screens/PinPadScreen';
import CategoriesScreen from '../screens/CategoriesScreen';
import CalendarScreen   from '../screens/CalendarScreen';
import ProfileScreen    from '../screens/ProfileScreen';

// Exported so screens can import and use it — fixes TS2322 type mismatch
export type RootStackParamList = {
  Tabs: undefined;
  EditNote: {
    note?: {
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
  } | undefined;
  PinPad: {
    mode: 'set' | 'verify';
    existingPin?: string;
    onPinSet?: (pin: string) => void;
    onSuccess?: () => void;
  };
};

// ─── Tab Navigator ────────────────────────────────────────────────────────────

const Tab = createBottomTabNavigator();

const TAB_ICONS: Record<string, string> = {
  Notes: '📒', Categories: '🏷', Calendar: '📅', Profile: '👤',
};

const TabNavigator = () => (
  <Tab.Navigator
    screenOptions={({ route }) => ({
      headerShown: false,
      tabBarStyle: {
        backgroundColor: '#0F1923',
        borderTopColor: '#1A2533',
        borderTopWidth: 1,
        height: 64,
        paddingBottom: 8,
      },
      tabBarActiveTintColor:   '#6C63FF',
      tabBarInactiveTintColor: '#3D4F63',
      tabBarLabel: ({ color }) => (
        <Text style={{ color, fontSize: 11, fontWeight: '600' }}>{route.name}</Text>
      ),
      tabBarIcon: ({ focused }) => (
        <View style={[tabStyles.iconWrap, focused && tabStyles.iconActive]}>
          <Text style={{ fontSize: 18 }}>{TAB_ICONS[route.name]}</Text>
        </View>
      ),
    })}
  >
    <Tab.Screen name="Notes"      component={HomeScreen} />
    <Tab.Screen name="Categories" component={CategoriesScreen} />
    <Tab.Screen name="Calendar"   component={CalendarScreen} />
    <Tab.Screen name="Profile"    component={ProfileScreen} />
  </Tab.Navigator>
);

const tabStyles = StyleSheet.create({
  iconWrap: {
    width: 36, height: 36, borderRadius: 10,
    justifyContent: 'center', alignItems: 'center',
  },
  iconActive: { backgroundColor: '#6C63FF22' },
});

// ─── Root Stack ───────────────────────────────────────────────────────────────

const Stack = createNativeStackNavigator<RootStackParamList>();

const AppNavigator = () => (
  <NavigationContainer>
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Tabs"     component={TabNavigator} />
      <Stack.Screen name="EditNote" component={EditNoteScreen} />
      <Stack.Screen name="PinPad"   component={PinPadScreen} />
    </Stack.Navigator>
  </NavigationContainer>
);

export default AppNavigator;