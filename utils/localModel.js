// utils/localModel.js
// Simple wrapper: gamit gihapon ang backend API (Hugging Face),
// pero gi-package siya as `classifyTray()` para tawagon sa ImageUploadScreen.

import { ANALYZE_URL } from './config';

/**
 * imageUri = local file URI sa tray image (gikan sa ImagePicker / ImageManipulator)
 * Returns: JSON response gikan sa backend (same format sa imong daang fetch).
 */
export async function classifyTray(imageUri) {
  if (!imageUri) {
    throw new Error('No image URI provided to classifyTray');
  }

  // FormData para i-upload ang tray image
  const formData = new FormData();
  formData.append('file', {
    uri: imageUri,
    name: 'tray.jpg',
    type: 'image/jpeg',
  });

  const res = await fetch(ANALYZE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    body: formData,
  });

  if (!res.ok) {
    const text = await res.text();
    console.log('Server response:', text);
    throw new Error(`Server error: ${res.status}`);
  }

  const json = await res.json();
  return json;
}
