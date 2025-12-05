// screens/SplashScreen.js
import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  StatusBar,
  TouchableWithoutFeedback,
  Animated,
  StyleSheet as RNStyleSheet,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

export default function SplashScreen({ navigation }) {
  const fade = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.9)).current;

  useEffect(() => {
    // Fade in + one-time pulse effect
    Animated.parallel([
      Animated.timing(fade, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.spring(scale, {
          toValue: 1.05,
          friction: 4,
          tension: 80,
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    // Auto navigate after ~2.5s
    const timer = setTimeout(() => navigation.replace('Onboarding'), 2500);
    return () => clearTimeout(timer);
  }, [fade, scale, navigation]);

  const goNow = () => navigation.replace('Onboarding');

  return (
    <TouchableWithoutFeedback onPress={goNow}>
      <View style={styles.root}>
        <StatusBar translucent backgroundColor="transparent" barStyle="light-content" hidden />

        {/* Gradient Background */}
        <View style={RNStyleSheet.absoluteFill}>
          <LinearGradient
            colors={['#1B5E20', '#2F6C3F', '#A5D6A7']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFillObject}
          />
        </View>

        {/* Center Logo + Title */}
        <Animated.View style={[styles.center, { opacity: fade, transform: [{ scale }] }]}>
          <Image source={require('../assets/RICESURE.png')} style={styles.logoMark} />
          <Text style={styles.wordmark}>RiceSure</Text>
        </Animated.View>
      </View>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },

  logoMark: {
    width: 96,
    height: 96,
    resizeMode: 'contain',
    marginBottom: 14,
    tintColor: '#fff',
  },

  wordmark: {
    color: '#fff',
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: 1.5,
    textAlign: 'center',
  },
});
