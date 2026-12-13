import { ApiConfig } from '../config/apiConfig';

/** Converted from flutter_app/lib/services/api_service.dart */
export class ApiException extends Error {
  constructor(message, statusCode) {
    super(message);
    this.name = 'ApiException';
    this.statusCode = statusCode;
  }

  toString() {
    return this.message;
  }
}

function detailToMessage(detail) {
  if (detail == null) {
    return 'Request failed';
  }
  if (typeof detail === 'string') {
    return detail;
  }
  if (Array.isArray(detail)) {
    // FastAPI validation errors: [{loc, msg, type}, ...]
    return detail.map(d => (d && d.msg ? d.msg : JSON.stringify(d))).join('; ');
  }
  return typeof detail === 'object' ? JSON.stringify(detail) : String(detail);
}

/**
 * A picked file from @react-native-documents/picker: { uri, name, type }.
 * React Native's FormData streams the file from its uri (the Flutter app sent the bytes).
 */
function fileFormPart(file, fallbackName) {
  return {
    uri: file.uri,
    name: file.name || fallbackName,
    type: file.type || 'application/octet-stream',
  };
}

class ApiServiceClass {
  constructor() {
    this._token = null;
  }

  setToken(token) {
    this._token = token;
  }

  get token() {
    return this._token;
  }

  _headers(jsonBody = true) {
    const h = {};
    if (jsonBody) {
      h['Content-Type'] = 'application/json';
    }
    if (this._token) {
      h.Authorization = `Bearer ${this._token}`;
    }
    return h;
  }

  async _send(path, options) {
    let res;
    try {
      res = await fetch(`${ApiConfig.baseUrl}${path}`, options);
    } catch (e) {
      throw new ApiException(
        `Network request failed. Make sure the backend is running at ${ApiConfig.baseUrl}`,
        0,
      );
    }
    const text = await res.text();
    let decoded = {};
    if (text) {
      try {
        decoded = JSON.parse(text);
      } catch (_) {
        decoded = { detail: text };
      }
    }
    if (res.status >= 200 && res.status < 300) {
      return decoded && typeof decoded === 'object' ? decoded : {};
    }
    const detail =
      decoded && typeof decoded === 'object' && !Array.isArray(decoded)
        ? decoded.detail
        : null;
    throw new ApiException(detailToMessage(detail), res.status);
  }

  get(path) {
    return this._send(path, { method: 'GET', headers: this._headers() });
  }

  post(path, body) {
    return this._send(path, {
      method: 'POST',
      headers: this._headers(),
      body: JSON.stringify(body ?? {}),
    });
  }

  put(path, body) {
    return this._send(path, {
      method: 'PUT',
      headers: this._headers(),
      body: JSON.stringify(body ?? {}),
    });
  }

  delete(path) {
    return this._send(path, { method: 'DELETE', headers: this._headers() });
  }

  /** POST /api/applications/apply — multipart fields: job_id + cv_file */
  uploadCv({ jobId, file }) {
    const form = new FormData();
    form.append('job_id', String(jobId));
    form.append('cv_file', fileFormPart(file, 'cv_file'));
    // Content-Type is left out on purpose: React Native adds the multipart boundary.
    return this._send('/api/applications/apply', {
      method: 'POST',
      headers: this._headers(false),
      body: form,
    });
  }

  /** Uploads any-format CV to universal analyzer, saves all 8 DB section tables, and matches all open jobs. */
  uploadUniversalCv({ file }) {
    const form = new FormData();
    form.append('file', fileFormPart(file, 'cv_file'));
    return this._send('/api/cv/upload-and-analyze', {
      method: 'POST',
      headers: this._headers(false),
      body: form,
    });
  }

  /** Uploads a company logo (PNG/JPG/WEBP/SVG) for the logged-in HR company. */
  uploadCompanyLogo({ file }) {
    const form = new FormData();
    form.append('file', fileFormPart(file, 'logo.png'));
    return this._send('/api/auth/company-logo', {
      method: 'POST',
      headers: this._headers(false),
      body: form,
    });
  }
}

export const ApiService = new ApiServiceClass();

/** Same text the Flutter screens showed with e.toString() */
export function errorMessage(e) {
  if (!e) {
    return 'Something went wrong';
  }
  return e.message || String(e);
}

/** Flutter's Uri.encodeQueryComponent */
export const encodeQuery = v => encodeURIComponent(v ?? '');
