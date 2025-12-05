// screens/OnboardingScreen.js
import React, { useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Dimensions, Image
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';

const { width: W } = Dimensions.get('window');

const COLOR = {
  bg: '#FFFFFF',
  card: '#F8F9F8',
  brand: '#2F6C3F',
  ink: '#101D12',
  inkMuted: '#69756D',
  dot: '#E0E0E0',
  dotActive: '#2F6C3F',
};

export default function OnboardingScreen({ navigation }) {
  const scrollRef = useRef(null);
  const [idx, setIdx] = useState(0);

  const slides = [
    {
      icon: 'verified',
      title: 'Know Your Rice',
      subtitle: 'RiceSure helps identify rice purity and possible adulteration using image-based AI.',
    },
    {
      icon: 'psychology',
      title: 'How It Works',
      subtitle: 'Take a photo of rice grains and our model analyzes the sample to estimate purity.',
    },
    {
      icon: 'wb-sunny',
      title: 'Photo Tips',
      subtitle: 'Use bright, even lighting · Plain background · 20–40 grains visible · Keep phone steady.',
    },
    {
      icon: null,
      title: 'RiceSure',
      subtitle: 'A Capstone Project of BSIT Students at HCDC\nthat detects rice adulteration through image-based classification.',
      showLogo: true,
    },
  ];

  const onScroll = (e) => {
    const x = e.nativeEvent.contentOffset.x;
    setIdx(Math.round(x / W));
  };

  const goNext = () => {
    if (idx < slides.length - 1) {
      scrollRef.current?.scrollTo({ x: (idx + 1) * W, animated: true });
    }
  };

  const skip = () => navigation.replace('ImageUpload');
  const getStarted = () => navigation.replace('ImageUpload');

  return (
    <SafeAreaView style={styles.safe}>
      {/* ✅ Status bar visible on white background */}
      <StatusBar style="dark" backgroundColor={COLOR.bg} />

      {/* Slides */}
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        {slides.map((s, i) => (
          <View key={i} style={[styles.slide, { width: W }]}>
            {s.showLogo ? (
              <Image
                source={require('../assets/RICESURE.png')}
                style={[styles.logo, { tintColor: COLOR.brand }]}
              />
            ) : (
              <View style={styles.iconWrap}>
                <MaterialIcons name={s.icon} size={40} color={COLOR.brand} />
              </View>
            )}
            <Text style={styles.title}>{s.title}</Text>
            <Text style={styles.subtitle}>{s.subtitle}</Text>
          </View>
        ))}
      </ScrollView>

      {/* Dots */}
      <View style={styles.dots}>
        {slides.map((_, i) => (
          <View key={i} style={[styles.dot, i === idx && styles.dotActive]} />
        ))}
      </View>

      {/* Bottom actions */}
      <View style={styles.bottomBar}>
        {idx < slides.length - 1 ? (
          <>
            <TouchableOpacity style={[styles.btn, styles.btnOutline]} onPress={skip}>
              <Text style={styles.btnOutlineText}>Skip</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.btn, styles.btnPrimary]} onPress={goNext}>
              <Text style={styles.btnPrimaryText}>Next</Text>
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity style={[styles.btn, styles.btnPrimary, { flex: 1 }]} onPress={getStarted}>
            <Text style={styles.btnPrimaryText}>Get Started</Text>
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLOR.bg },
  slide: { flex: 1, paddingHorizontal: 28, alignItems: 'center', justifyContent: 'center' },
  iconWrap: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: COLOR.card,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 18,
  },
  logo: { width: 90, height: 90, resizeMode: 'contain', marginBottom: 20 },
  title: { color: COLOR.ink, fontSize: 24, fontWeight: '900', textAlign: 'center' },
  subtitle: { color: COLOR.inkMuted, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 8 },
  dots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLOR.dot, marginHorizontal: 5 },
  dotActive: { backgroundColor: COLOR.dotActive, width: 18 },
  bottomBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, gap: 12 },
  btn: { height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flex: 1 },
  btnPrimary: { backgroundColor: COLOR.brand },
  btnPrimaryText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  btnOutline: { borderWidth: 1.5, borderColor: COLOR.inkMuted, backgroundColor: '#fff' },
  btnOutlineText: { color: COLOR.ink, fontWeight: '800', fontSize: 15 },
});
