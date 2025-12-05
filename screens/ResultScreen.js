// screens/ResultScreen.js
import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  View, Text, Image, StyleSheet, TouchableOpacity,
  ActivityIndicator, Alert, ScrollView, Share, Modal, Animated, Easing,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { MaterialIcons } from '@expo/vector-icons';
import Svg, { Path, Circle } from 'react-native-svg';
// ⬇️ OFFLINE: use local model
import { classifyTray } from '../utils/localModel';

const DEFAULT_COLORS = {
  bg: '#F8F9F8',
  card: '#FFFFFF',
  brand: '#2F6C3F',
  ink: '#101D12',
  inkMuted: '#6A756F',
  line: '#E6EAE7',
  subtle: '#F3F6F4',
  softGreen: '#EFF7F1',
  softWarn: '#FFE9EA',
};
const DEFAULT_T = (k) =>
  ({
    verdict: 'Verdict',
    purity: 'Purity',
    grains: 'Grains',
    detections: 'Detections',
    varietyBreakdown: 'Variety breakdown',
    analyzeImage: 'Analyzing image…',
    reAnalyze: 'Re-Analyze',
    newScan: 'New Scan',
  }[k] ?? k);

const RAD = Math.PI / 180;
const pct = (v) => `${Number(v).toFixed(1)}%`;
const polarToCartesian = (cx, cy, r, angle) => {
  const a = (angle - 90) * RAD;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
};
const describeArc = (cx, cy, r, startAngle, endAngle) => {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
};

export default function ResultScreen({ route, navigation }) {
  const app = typeof useApp === 'function' ? useApp() : null;
  const colors = app?.colors ?? DEFAULT_COLORS;
  const t = app?.t ?? DEFAULT_T;
  const insets = useSafeAreaInsets();
  const params = route?.params ?? {};
  const image = params.image ?? null;
  const initialRaw = params.raw ?? null;
  const fallbackPrediction = params.prediction ?? null;

  const [loading, setLoading] = useState(false);
  const [payload, setPayload] = useState(initialRaw);
  const [showOverlay, setShowOverlay] = useState(true);
  const [imgModal, setImgModal] = useState(false);

  const appear = useRef(new Animated.Value(0)).current;

  const overlayUri =
    payload?.overlay_data_url ??
    payload?.overlay_url ??
    payload?.debug_overlay_url ??
    payload?.original_image ??
    null;

  const totalAll = Number.isFinite(payload?.total_grains) ? payload.total_grains : 0;
  const counts = payload?.counts_per_class || null;

  const purity = Number.isFinite(payload?.purity_percent) ? payload.purity_percent : null;

  const threshold = Number.isFinite(payload?.effective_threshold)
    ? payload.effective_threshold
    : (Number.isFinite(payload?.purity_threshold) ? payload.purity_threshold : 92);

  const entries = useMemo(() => {
    if (!counts) return [];
    return Object.entries(counts)
      .filter(([, cnt]) => Number(cnt) > 0)
      .sort((a, b) => b[1] - a[1]);
  }, [counts]);

  const detectedTotal = useMemo(
    () => entries.reduce((acc, [, cnt]) => acc + Number(cnt || 0), 0),
    [entries]
  );

  const nothingDetected = detectedTotal === 0;

  const backendVerdict = payload?.verdict || fallbackPrediction || '—';
  const displayVerdict = nothingDetected ? 'NO GRAINS DETECTED' : backendVerdict;

  const attention = !nothingDetected && Number.isFinite(purity) ? purity < threshold : false;
  const dominantVariety = !nothingDetected && entries.length ? entries[0][0] : null;

  useEffect(() => {
    Animated.timing(appear, {
      toValue: 1,
      duration: 450,
      useNativeDriver: true,
      easing: Easing.out(Easing.cubic)
    }).start();
  }, [payload]);

  // ⬇️ OFFLINE re-analyze using local model
  async function analyzeImage() {
    if (!image) {
      Alert.alert('No image', 'Please select or capture an image first.');
      return;
    }
    setLoading(true);
    try {
      const data = await classifyTray(image);
      setPayload(data);
    } catch (e) {
      Alert.alert('Analyze error', e?.message || String(e));
    } finally {
      setLoading(false);
    }
  }

  async function shareReport() {
    const lines = [
      'RiceSure Analysis',
      displayVerdict ? `• ${t('verdict')}: ${displayVerdict}` : null,
      purity != null ? `• ${t('purity')}: ${pct(purity)}` : null,
      totalAll ? `• ${t('grains')}: ${totalAll}` : null,
      dominantVariety ? `• Dominant: ${dominantVariety}` : null,
    ].filter(Boolean).join('\n');
    try {
      await Share.share({ message: lines });
    } catch (e) {
      Alert.alert('Share failed', String(e?.message || e));
    }
  }

  const pieColors = ['#2F6C3F', '#4BA55B', '#86C58F', '#B4DDB8', '#D8EFDA', '#7BAFAD', '#C9E6F0'];
  const pie = useMemo(() => {
    if (!entries.length) return [];
    const total = detectedTotal || 1;
    let start = 0;
    return entries.slice(0, 6).map(([label, value], i) => {
      const angle = (value / total) * 360;
      const end = start + angle;
      const d = describeArc(50, 50, 40, start, end);
      start = end;
      return { label, value, d, color: pieColors[i % pieColors.length] };
    });
  }, [entries, detectedTotal]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <StatusBar style="dark" backgroundColor={colors.bg} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={[styles.iconBtn, { backgroundColor: colors.subtle }]}
          onPress={() => navigation.goBack()}
          disabled={loading}
        >
          <MaterialIcons name="arrow-back" size={22} color={colors.ink} />
        </TouchableOpacity>

        <Text style={[styles.headerTitle, { color: colors.ink }]}>RiceSure</Text>

        <TouchableOpacity
          style={[styles.iconBtn, { backgroundColor: colors.subtle }]}
          onPress={shareReport}
          disabled={loading}
        >
          <MaterialIcons name="share" size={18} color={colors.ink} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120 }}>

        {/* Image */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => setImgModal(true)}
          style={[styles.imageCard, { borderColor: colors.line, backgroundColor: colors.subtle }]}
          disabled={loading}
        >
          {overlayUri && showOverlay ? (
            <Image source={{ uri: overlayUri }} style={styles.mainImage} />
          ) : image ? (
            <Image source={{ uri: image }} style={styles.mainImage} />
          ) : (
            <View style={[styles.mainImage, { alignItems: 'center', justifyContent: 'center' }]}>
              <Text style={{ color: colors.inkMuted }}>No image</Text>
            </View>
          )}

          <View style={styles.imageTopBar}>
            <TouchableOpacity
              onPress={() => overlayUri && setShowOverlay(v => !v)}
              style={[
                styles.toggle,
                {
                  borderColor: colors.line,
                  backgroundColor: '#fff',
                  opacity: overlayUri ? 1 : 0.5,
                },
              ]}
              activeOpacity={overlayUri ? 0.85 : 1}
              disabled={loading || !overlayUri}
            >
              <View style={[styles.dot, { backgroundColor: showOverlay && overlayUri ? colors.brand : colors.line }]} />
              <Text style={[styles.toggleText, { color: colors.ink }]}>{t('detections')}</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>

        {/* Empty state when no grains detected */}
        {nothingDetected && (
          <View style={[styles.emptyCard, { borderColor: colors.line, backgroundColor: colors.card }]}>
            <View style={styles.emptyHeader}>
              <View style={[styles.emptyIconWrap, { backgroundColor: colors.softWarn }]}>
                <MaterialIcons name="search-off" size={22} color="#E33B3B" />
              </View>

              <View style={{ flex: 1 }}>
                <Text style={[styles.emptyTitle, { color: colors.ink }]}>
                  No grains detected
                </Text>
                <Text style={[styles.emptySubtitle, { color: colors.inkMuted }]}>
                  Add more grains and retake a clearer photo.
                </Text>
              </View>
            </View>

            <View style={[styles.emptyDivider, { backgroundColor: colors.line }]} />

            <Text style={[styles.emptySectionTitle, { color: colors.ink }]}>
              How to take a proper photo
            </Text>

            <View style={styles.tipsList}>
              {[
                "Use a plain background.",
                "Spread grains apart — avoid overlapping.",
                "Take the photo in bright, even lighting.",
                "Avoid shadows and reflections.",
                "Keep the camera steady and focused.",
                "Fill most of the frame with the grains."
              ].map((tip, i) => (
                <View key={i} style={styles.tipRow}>
                  <View style={[styles.tipDot, { backgroundColor: colors.brand }]} />
                  <Text style={[styles.tipText, { color: colors.inkMuted }]}>{tip}</Text>
                </View>
              ))}
            </View>

            <View style={[styles.emptyFooterNote, { backgroundColor: colors.subtle }]}>
              <MaterialIcons name="info-outline" size={16} color={colors.inkMuted} />
              <Text style={[styles.emptyFooterText, { color: colors.inkMuted }]}>
                For best results, use 20–40 grains in one photo.
              </Text>
            </View>
          </View>
        )}

        {/* Metrics */}
        {!nothingDetected && (
          <Animated.View style={{ opacity: appear }}>
            <View style={styles.grid}>

              {/* Verdict */}
              <View style={[
                styles.tile,
                {
                  backgroundColor: attention ? colors.softWarn : colors.softGreen,
                  borderColor: attention ? '#FFD2D5' : '#D6E6DA'
                }
              ]}>
                <View style={styles.tileHeader}>
                  <Text style={[
                    styles.tileValue,
                    { color: attention ? '#E33B3B' : '#1E7A3B' }
                  ]}>
                    {String(displayVerdict).toUpperCase()}
                  </Text>
                  <MaterialIcons
                    name={attention ? 'error-outline' : 'verified'}
                    size={16}
                    color={attention ? '#E33B3B' : '#1E7A3B'}
                  />
                </View>
                <Text style={[
                  styles.tileLabel,
                  { color: attention ? '#E33B3B' : '#1E7A3B', marginTop: 29 }
                ]}>
                  {t('verdict')}
                </Text>
              </View>

              {/* Purity ring */}
              <View style={[styles.tile, { backgroundColor: colors.card, borderColor: colors.line }]}>
                <View style={styles.purityRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.tileCaption, { color: colors.inkMuted }]}>
                      Threshold {pct(threshold)}
                    </Text>
                    <Text style={[styles.tileValueBig, { color: colors.ink }]} numberOfLines={1}>
                      {Number.isFinite(purity) ? pct(purity) : '—'}
                    </Text>
                    <Text style={[styles.tileLabel, { color: colors.inkMuted }]}>{t('purity')}</Text>
                  </View>

                  <Svg width={40} height={40} viewBox="0 0 50 50" style={{ marginRight: 7 }}>
                    <Path
                      d={describeArc(25, 25, 18, 0, 359.999)}
                      fill="none"
                      stroke={colors.subtle}
                      strokeWidth={8}
                    />
                    {Number.isFinite(purity) && (
                      <Path
                        d={describeArc(25, 25, 18, 0, (Math.min(purity, 100) / 100) * 359.999)}
                        fill="none"
                        stroke={colors.brand}
                        strokeWidth={8}
                        strokeLinecap="round"
                      />
                    )}
                  </Svg>
                </View>
              </View>

              {/* Grains */}
              <View style={[styles.tile, { backgroundColor: colors.card, borderColor: colors.line }]}>
                <View style={styles.tileHeader}>
                  <Text style={[styles.tileValueBigSm, { color: colors.ink }]}>
                    {String(totalAll)}
                  </Text>
                </View>
                <Text style={[styles.tileLabel, { color: colors.inkMuted, marginTop: 11 }]}>
                  {t('grains')}
                </Text>
              </View>

              {/* Dominant variety */}
              <View style={[styles.tile, { backgroundColor: colors.card, borderColor: colors.line }]}>
                <View style={styles.tileHeader}>
                  <Text style={[styles.tileValue, { color: colors.ink }]} numberOfLines={1}>
                    {dominantVariety ? String(dominantVariety).toUpperCase() : '—'}
                  </Text>
                  <MaterialIcons name="spa" size={16} color={colors.brand} />
                </View>
                <Text style={[styles.tileLabel, { color: colors.inkMuted, marginTop: 26 }]}>
                  Variety
                </Text>
              </View>

            </View>
          </Animated.View>
        )}

        {/* Variety breakdown */}
        {!nothingDetected && (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }]}>
            <Text style={[styles.cardTitle, { color: colors.ink }]}> {t('varietyBreakdown')} </Text>
            <View style={styles.divider} />

            {entries.length ? (
              <View style={styles.pieRow}>
                <Svg width={120} height={120} viewBox="0 0 100 100">
                  {pie.length === 1 ? (
                    <Circle
                      cx="50"
                      cy="50"
                      r="40"
                      fill="none"
                      stroke={pie[0].color}
                      strokeWidth="20"
                    />
                  ) : (
                    pie.map((p, idx) => (
                      <Path
                        key={idx}
                        d={p.d}
                        fill="none"
                        stroke={p.color}
                        strokeWidth={20}
                        strokeLinecap="butt"
                      />
                    ))
                  )}
                </Svg>

                <View style={{ flex: 1 }}>
                  {entries.slice(0, 6).map(([label, value], idx) => (
                    <View key={idx} style={styles.legendRow}>
                      <View style={[
                        styles.legendSwatch,
                        { backgroundColor: pieColors[idx % pieColors.length] }
                      ]} />
                      <Text style={{ fontWeight: '700', flex: 1, color: colors.ink }}>
                        {label}
                      </Text>
                      <Text style={{ color: colors.ink }}>
                        {value} ({((value / (detectedTotal || 1)) * 100).toFixed(1)}%)
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : (
              <Text style={{ color: colors.inkMuted, lineHeight: 18 }}>
                No varieties detected. Try a clearer photo with more grains and even lighting.
              </Text>
            )}
          </View>
        )}

      </ScrollView>

      {/* Footer actions */}
      <View style={[
        styles.actionBar,
        {
          backgroundColor: colors.card,
          borderTopColor: colors.line,
          paddingBottom: Math.max(10, insets.bottom + 8)
        }
      ]}>
        <TouchableOpacity
          style={[styles.btn, { backgroundColor: colors.brand, flex: 1, opacity: loading ? 0.8 : 1 }]}
          onPress={analyzeImage}
          disabled={loading}
        >
          <MaterialIcons name="autorenew" size={20} color="#fff" style={{ marginRight: 8 }} />
          <Text style={styles.btnPrimaryText}>{t('reAnalyze')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.btn,
            {
              backgroundColor: '#fff',
              borderWidth: 1.5,
              borderColor: colors.line,
              flex: 1,
              opacity: loading ? 0.8 : 1
            }
          ]}
          onPress={() => navigation.replace('ImageUpload')}
          disabled={loading}
        >
          <MaterialIcons name="photo-camera" size={20} color={colors.brand} style={{ marginRight: 8 }} />
          <Text style={[styles.btnSecondaryText, { color: colors.brand }]}>
            {t('newScan')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Loading Overlay */}
      {loading && (
        <View style={styles.loadingOverlay} pointerEvents="auto">
          <View style={[styles.loadingCard, { backgroundColor: colors.card, borderColor: colors.line }]}>
            <ActivityIndicator size="large" color={colors.brand} />
            <Text style={[styles.loadingTitle, { color: colors.ink }]}>
              Re-analyzing image…
            </Text>
            <Text style={[styles.loadingSub, { color: colors.inkMuted }]}>
              Please keep the app open.
            </Text>
          </View>
        </View>
      )}

      {/* Fullscreen image modal */}
      <Modal visible={imgModal} animationType="fade" transparent onRequestClose={() => setImgModal(false)}>
        <View style={{ flex: 1, backgroundColor: '#000' }}>
          <View style={{
            paddingTop: insets.top + 6,
            paddingHorizontal: 12,
            flexDirection: 'row',
            alignItems: 'center'
          }}>
            <TouchableOpacity style={styles.modalIconBtn} onPress={() => setImgModal(false)} disabled={loading}>
              <MaterialIcons name="close" size={22} color="#fff" />
            </TouchableOpacity>
            <View style={{ flex: 1 }} />
            <TouchableOpacity
              onPress={() => overlayUri && setShowOverlay(v => !v)}
              style={[styles.toggle, { backgroundColor: 'rgba(255,255,255,0.18)', borderColor: 'transparent' }]}
              activeOpacity={overlayUri ? 0.85 : 1}
              disabled={loading || !overlayUri}
            >
              <View style={[
                styles.dot,
                { backgroundColor: overlayUri && showOverlay ? '#fff' : 'rgba(255,255,255,0.5)' }
              ]} />
              <Text style={[styles.toggleText, { color: '#fff' }]}>Detections</Text>
            </TouchableOpacity>
          </View>

          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            {overlayUri && showOverlay ? (
              <Image source={{ uri: overlayUri }} style={{ width: '100%', height: '100%', resizeMode: 'contain' }} />
            ) : image ? (
              <Image source={{ uri: image }} style={{ width: '100%', height: '100%', resizeMode: 'contain' }} />
            ) : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },

  header: {
    paddingHorizontal: 16, paddingVertical: 8,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 20, fontWeight: '900' },

  imageCard: { marginTop: 4, borderRadius: 16, overflow: 'hidden', borderWidth: 1 },
  mainImage: { width: '100%', aspectRatio: 4 / 3 },
  imageTopBar: { position: 'absolute', top: 10, left: 10, right: 10, flexDirection: 'row', justifyContent: 'space-between' },

  toggle: { flexDirection: 'row', alignItems: 'center', borderRadius: 999, paddingVertical: 6, paddingHorizontal: 10, borderWidth: 1 },
  dot: { width: 10, height: 10, borderRadius: 6, marginRight: 8 },
  toggleText: { fontWeight: '800', fontSize: 12 },

  grid: { marginTop: 8, flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
  tile: {
    flexBasis: '48%',
    minHeight: 85,
    marginTop: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    justifyContent: 'flex-start',
  },
  tileHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tileValue: { fontSize: 17, fontWeight: '900' },
  tileValueBig: { fontSize: 26, fontWeight: '900', marginTop: 2 },
  tileValueBigSm: { fontSize: 30, fontWeight: '900' },
  tileLabel: { fontSize: 13 },
  tileCaption: { fontSize: 11, marginTop: 2 },

  card: { borderRadius: 16, borderWidth: 1, padding: 12, marginTop: 10 },
  cardTitle: { fontWeight: '900', fontSize: 16 },
  divider: { height: 1, marginVertical: 6 },

  actionBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    borderTopWidth: 1, paddingHorizontal: 16, paddingTop: 10,
    flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  btn: { height: 48, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  btnPrimaryText: { color: '#fff', fontWeight: '900', fontSize: 15 },
  btnSecondaryText: { fontWeight: '900', fontSize: 15 },

  modalIconBtn: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center', justifyContent: 'center'
  },

  pieRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  legendSwatch: { width: 10, height: 10, marginRight: 8, borderRadius: 2 },

  purityRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },

  emptyCard: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  emptyHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  emptyIconWrap: {
    width: 38, height: 38, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  emptyTitle: { fontSize: 17, fontWeight: '900' },
  emptySubtitle: { fontSize: 13, marginTop: 2, lineHeight: 18 },
  emptyDivider: { height: 1, marginVertical: 10, opacity: 0.9 },
  emptySectionTitle: { fontSize: 14, fontWeight: '800', marginBottom: 6 },
  tipsList: { marginTop: 2, gap: 6 },
  tipRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  tipDot: { width: 7, height: 7, borderRadius: 4, marginTop: 6 },
  tipText: { flex: 1, fontSize: 13, lineHeight: 18 },
  emptyFooterNote: {
    marginTop: 10, borderRadius: 10,
    paddingVertical: 8, paddingHorizontal: 10,
    flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  emptyFooterText: { fontSize: 12, lineHeight: 16, flex: 1 },

  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  loadingCard: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 8,
  },
  loadingTitle: { fontSize: 16, fontWeight: '900', marginTop: 4 },
  loadingSub: { fontSize: 12, lineHeight: 16 },
});
