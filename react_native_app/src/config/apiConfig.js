import { Platform } from 'react-native';

/**
 * Converted from flutter_app/lib/config/api_config.dart
 *
 * Flutter override: --dart-define=API_BASE_URL=http://your-host:8000
 * React Native override: set API_BASE_URL below, e.g. 'http://192.168.1.10:8000'
 * (leave it empty to use the same defaults as the Flutter app).
 *
 * Phone connected over USB: run `adb reverse tcp:8000 tcp:8000` once so that
 * 127.0.0.1:8000 on the phone reaches the FastAPI backend on your PC.
 */
export const API_BASE_URL = '';

export const ApiConfig = {
  get baseUrl() {
    if (API_BASE_URL) {
      return API_BASE_URL;
    }

    // Android (same default as the Flutter app)
    if (Platform.OS === 'android') {
      return 'http://127.0.0.1:8000';
    }
    // iOS and other platforms
    return 'http://127.0.0.1:8000';
  },
};
