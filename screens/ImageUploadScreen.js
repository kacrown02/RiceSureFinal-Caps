// screens/ImageUploadScreen.js
import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert,
  Image, ScrollView, Linking, Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import { MaterialIcons } from '@expo/vector-icons';
// ⬇️ OFFLINE: use local model instead of ANALYZE_URL
import { classifyTray } from '../utils/localModel';

const COLOR = {
  bg: '#F8F9F8',
  card: '#FFFFFF',
  brand: '#2F6C3F',
  ink: '#101D12',
  inkMuted: '#69756D',
  line: '#E6EAE7',
  subtle: '#F3F6F4',
  softGreen: '#EFF7F1',
  softWarn: '#FFE9EA',
};

const LOGO = { header: 22, overlay: 52 };

const MAX_BYTES = 10 * 1024 * 1024;
const TARGET_MAX_DIM = 1400;

const getMediaTypes = () =>
  (ImagePicker?.MediaType && ImagePicker.MediaType.Images) ||
  (ImagePicker?.MediaTypeOptions && ImagePicker.MediaTypeOptions.Images);

export default function ImageUploadScreen({ navigation }) {
  const [image, setImage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);

  const controllerRef = useRef(null);

  // ⬇️ OFFLINE: no PING_URL / no fetch to server
  useEffect(() => {
    return () => { try { controllerRef.current?.abort?.(); } catch {} };
  }, []);

  const getDims = (uri) =>
    new Promise((resolve) => {
      Image.getSize(
        uri,
        (w, h) => resolve({ w, h }),
        () => resolve({ w: 0, h: 0 })
      );
    });

  const compressIfNeeded = async (uri) => {
    try {
      const { w, h } = await getDims(uri);
      let actions = [];
      if (w && h) {
        const long = Math.max(w, h);
        if (long > TARGET_MAX_DIM) {
          if (w >= h) actions = [{ resize: { width: TARGET_MAX_DIM } }];
          else actions = [{ resize: { height: TARGET_MAX_DIM } }];
        }
      } else {
        actions = [{ resize: { width: TARGET_MAX_DIM } }];
      }
      const out = await ImageManipulator.manipulateAsync(
        uri,
        actions,
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
      );
      return out.uri;
    } catch {
      return uri;
    }
  };

  const ensureUnderSizeLimit = async (uri) => {
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) throw new Error('File not found.');
    if (typeof info.size === 'number' && info.size > MAX_BYTES) {
      throw new Error('Image is too large. Please select a smaller image (<10 MB).');
    }
  };

  // ⬇️ OFFLINE: local TFLite instead of sendImageToBackend()
  const sendImageToLocalModel = async (uri, mimeType, fileName) => {
    if (loading) return;
    setLoading(true);
    setStatus('Preparing image…');

    try {
      const compressedUri = await compressIfNeeded(uri);
      await ensureUnderSizeLimit(compressedUri);

      // optional: we still compute filename/type (for logging if needed)
      const filename = fileName || compressedUri.split('/').pop() || 'photo.jpg';
      let type = mimeType || 'image/jpeg';
      if (!mimeType) {
        const match = /\.(\w+)$/.exec(filename);
        const ext = (match?.[1] || 'jpg').toLowerCase();
        type = ext === 'png' ? 'image/png' : 'image/jpeg';
      }
      if (type === 'image/jpg') type = 'image/jpeg';

      setStatus('Analyzing locally…');

      // 👉 call offline TFLite model
      const data = await classifyTray(compressedUri);

      const summary =
        data?.majority_variety
          ? `${data.majority_variety} • ${data.purity_percent}% • ${data.verdict}`
          : data?.message ?? data?.prediction ?? 'No result';

      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      navigation.navigate('ResultScreen', {
        image: compressedUri,
        prediction: summary,
        raw: data,
        from: 'upload',
      });
    } catch (e) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const msg = e?.message || String(e);
      Alert.alert('Analysis Failed', msg);
    } finally {
      setLoading(false);
      setStatus('');
      controllerRef.current = null;
    }
  };

  const ensureCameraPermission = async () => {
    const current = await ImagePicker.getCameraPermissionsAsync();
    if (current.status === 'granted') return true;
    const req = await ImagePicker.requestCameraPermissionsAsync();
    if (req.status === 'granted') return true;
    Alert.alert('Camera blocked', 'Enable camera permission in Settings.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Open Settings', onPress: () => Linking.openSettings() },
    ]);
    return false;
  };

  const ensureLibraryPermission = async () => {
    const current = await ImagePicker.getMediaLibraryPermissionsAsync();
    if (current.status === 'granted') return true;
    const req = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (req.status === 'granted') return true;
    Alert.alert('Photos blocked', 'Enable Photos/Media permission in Settings.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Open Settings', onPress: () => Linking.openSettings() },
    ]);
    return false;
  };

  const takePhoto = async () => {
    if (loading) return;
    const ok = await ensureCameraPermission();
    if (!ok) return;

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: getMediaTypes(),
      allowsEditing: false,
      quality: 1,
    });
    if (result?.canceled) return;

    const asset = result.assets?.[0];
    if (!asset) return;
    setImage(asset.uri);
    await sendImageToLocalModel(asset.uri, asset.mimeType, asset.fileName);
  };

  const pickFromGallery = async () => {
    if (loading) return;
    const ok = await ensureLibraryPermission();
    if (!ok) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: getMediaTypes(),
      allowsEditing: false,
      quality: 1,
      selectionLimit: 1,
    });
    if (result?.canceled) return;

    const asset = result.assets?.[0];
    if (!asset) return;
    setImage(asset.uri);
    await sendImageToLocalModel(asset.uri, asset.mimeType, asset.fileName);
  };

  const handleCancel = () => {
    try { controllerRef.current?.abort?.(); } catch {}
    setLoading(false);
    setStatus('');
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" backgroundColor={COLOR.bg} />

      {/* Header — logo is decorative (NO back action) */}
      <View style={styles.header}>
        <View style={styles.logoBtn} pointerEvents="none">
          <Image
            source={require('../assets/RICESURE.png')}
            style={styles.logoBtnImg}
          />
        </View>

        <Text style={styles.headerTitle}>RiceSure</Text>

        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => setHelpOpen(true)}
          disabled={loading}
          activeOpacity={0.9}
        >
          {/* Tips icon */}
          <MaterialIcons name="emoji-objects" size={22} color={COLOR.brand} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        pointerEvents={loading ? 'none' : 'auto'}
      >
        {/* Main Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.title}>New Scan</Text>
            <Text style={styles.subtitle}>
              Capture or upload a tray photo for analysis.
            </Text>
          </View>

          {image ? (
            <View style={styles.previewWrap}>
              <Image source={{ uri: image }} style={styles.preview} />

              <View style={styles.previewTopBar}>
                <View style={styles.previewChip}>
                  <View style={[styles.dot, { backgroundColor: COLOR.brand }]} />
                  <Text style={styles.previewChipText}>Selected</Text>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => setImage(null)}
                style={styles.previewClose}
                disabled={loading}
                activeOpacity={0.9}
              >
                <MaterialIcons name="close" size={20} color="#fff" />
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.dropzone}>
              <View style={styles.dropIconWrap}>
                <MaterialIcons name="image" size={28} color={COLOR.brand} />
              </View>
              <Text style={styles.dropTitle}>No image yet</Text>
              <Text style={styles.dropSub}>
                Use good lighting and a plain background for best results.
              </Text>
            </View>
          )}

          {/* Actions */}
          <View style={{ marginTop: 14 }}>
            <ButtonPrimary
              label={loading ? 'Working…' : 'Take Photo'}
              icon="photo-camera"
              onPress={takePhoto}
              disabled={loading}
            />
            <ButtonOutline
              label="Upload Image"
              icon="photo-library"
              onPress={pickFromGallery}
              disabled={loading}
            />
          </View>
        </View>
      </ScrollView>

      {/* Loading overlay */}
      {loading && (
        <View style={styles.loadingOverlay} pointerEvents="auto">
          <View style={[styles.loadingCard, { backgroundColor: COLOR.card, borderColor: COLOR.line }]}>
            <Image
              source={require('../assets/RICESURE.png')}
              style={{
                width: LOGO.overlay,
                height: LOGO.overlay,
                resizeMode: 'contain',
                tintColor: COLOR.brand,
                marginBottom: 10,
              }}
            />
            <Text style={styles.loadingTitle}>{status || 'Analyzing image…'}</Text>
            <Text style={styles.loadingSub}>Please keep the app open.</Text>
            <ActivityIndicator size="large" color={COLOR.brand} style={{ marginTop: 12 }} />

            <TouchableOpacity style={styles.cancelBtn} onPress={handleCancel} activeOpacity={0.9}>
              <MaterialIcons name="close" size={18} color={COLOR.brand} style={{ marginRight: 6 }} />
              <Text style={styles.cancelTxt}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Help Modal */}
      <Modal visible={helpOpen} transparent animationType="fade" onRequestClose={() => setHelpOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.helpCard, { backgroundColor: COLOR.card, borderColor: COLOR.line }]}>
            <View style={styles.helpHeader}>
              <View style={[styles.helpIconWrap, { backgroundColor: COLOR.softGreen }]}>
                <MaterialIcons name="emoji-objects" size={20} color={COLOR.brand} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.helpTitle}>Better Rice Photos</Text>
                <Text style={styles.helpSubtitle}>Follow these for more accurate scans.</Text>
              </View>
            </View>

            <View style={styles.helpDivider} />

            {[
              { icon: 'wb-sunny', text: 'Bright, even lighting. Avoid harsh shadows and glare.' },
              { icon: 'center-focus-weak', text: 'Fill the frame with grains on a flat, plain background.' },
              { icon: 'grid-on', text: 'Keep grains centered & level; avoid perspective tilt.' },
              { icon: 'motion-photos-off', text: 'Hold still or place phone on a stable surface.' },
              { icon: 'add', text: 'Aim for 20–40 grains visible for stronger results.' },
            ].map((it, i) => (
              <View key={i} style={styles.tipRow}>
                <MaterialIcons name={it.icon} size={16} color={COLOR.inkMuted} style={{ marginRight: 8 }} />
                <Text style={styles.helpText}>{it.text}</Text>
              </View>
            ))}

            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 14 }}>
              <TouchableOpacity onPress={() => setHelpOpen(false)} style={styles.helpClose} activeOpacity={0.9}>
                <Text style={styles.helpCloseText}>Got it</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

/* Buttons */
function ButtonPrimary({ label, icon, onPress, disabled }) {
  return (
    <TouchableOpacity
      style={[styles.btn, styles.btnPrimary, disabled && styles.btnDisabled]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.9}
    >
      <MaterialIcons name={icon} size={20} color="#fff" style={{ marginRight: 8 }} />
      <Text style={styles.btnPrimaryText}>{label}</Text>
    </TouchableOpacity>
  );
}

function ButtonOutline({ label, icon, onPress, disabled }) {
  return (
    <TouchableOpacity
      style={[styles.btn, styles.btnOutline, disabled && styles.btnDisabled]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.9}
    >
      <MaterialIcons name={icon} size={20} color={COLOR.brand} style={{ marginRight: 8 }} />
      <Text style={styles.btnOutlineText}>{label}</Text>
    </TouchableOpacity>
  );
}

/* Styles (same as before) */
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLOR.bg },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between',
  },
  logoBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLOR.softGreen,
    borderWidth: 1,
    borderColor: '#D6E6DA',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  logoBtnImg: {
    width: LOGO.header,
    height: LOGO.header,
    resizeMode: 'contain',
    tintColor: COLOR.brand,
  },
  iconBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: COLOR.subtle,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLOR.line,
  },
  headerTitle: { fontSize: 20, fontWeight: '900', color: COLOR.ink },
  container: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingBottom: 24,
    paddingTop: 10,
  },
  card: {
    marginTop: 10,
    backgroundColor: COLOR.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLOR.line,
    padding: 14,
  },
  cardHeader: { paddingHorizontal: 4, paddingVertical: 4 },
  title: { fontSize: 18, fontWeight: '900', color: COLOR.ink },
  subtitle: { fontSize: 13, color: COLOR.inkMuted, marginTop: 4 },
  previewWrap: {
    marginTop: 10,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLOR.line,
    backgroundColor: COLOR.subtle,
  },
  preview: { width: '100%', aspectRatio: 4 / 3.5 },
  previewTopBar: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  previewChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: COLOR.line,
    backgroundColor: '#fff',
  },
  previewChipText: { fontWeight: '800', fontSize: 12, color: COLOR.ink },
  dot: { width: 10, height: 10, borderRadius: 6, marginRight: 8 },
  previewClose: {
    position: 'absolute',
    top: 10, left: 10,
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.6)',
  },
  dropzone: {
    marginTop: 10,
    width: '100%',
    aspectRatio: 4 / 3.5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLOR.line,
    backgroundColor: COLOR.subtle,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    gap: 6,
  },
  dropIconWrap: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLOR.line,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 4,
  },
  dropTitle: { fontSize: 15, fontWeight: '800', color: COLOR.ink },
  dropSub: { fontSize: 12, color: COLOR.inkMuted, textAlign: 'center', lineHeight: 17 },
  btn: {
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  btnPrimary: { backgroundColor: COLOR.brand },
  btnPrimaryText: { color: '#fff', fontWeight: '900', fontSize: 15 },
  btnOutline: {
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: COLOR.line,
  },
  btnOutlineText: { color: COLOR.brand, fontWeight: '900', fontSize: 15 },
  btnDisabled: { opacity: 0.6 },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(16, 29, 18, 0.45)',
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
    gap: 6,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  loadingTitle: { fontSize: 16, fontWeight: '900', color: COLOR.ink, marginTop: 2 },
  loadingSub: { fontSize: 12, color: COLOR.inkMuted },
  cancelBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLOR.brand,
    backgroundColor: '#fff',
  },
  cancelTxt: { color: COLOR.brand, fontWeight: '900', fontSize: 14 },
  modalOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  helpCard: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  helpHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  helpIconWrap: {
    width: 38, height: 38, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  helpTitle: { fontSize: 16, fontWeight: '900', color: COLOR.ink },
  helpSubtitle: { fontSize: 12.5, color: COLOR.inkMuted, marginTop: 2 },
  helpDivider: { height: 1, backgroundColor: COLOR.line, marginVertical: 10 },
  tipRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 6 },
  helpText: { color: COLOR.inkMuted, fontSize: 13, flex: 1, lineHeight: 18 },
  helpClose: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1.5,
    borderColor: COLOR.brand,
    backgroundColor: '#fff',
  },
  helpCloseText: { color: COLOR.brand, fontWeight: '900' },
});
