import {
  errorCodes,
  isErrorWithCode,
  pick,
  types,
} from '@react-native-documents/picker';

/**
 * FilePicker.platform.pickFiles(...) equivalent.
 * Returns { uri, name, type, size } or null when the user cancels.
 *  - kind 'any'   -> FileType.any (CVs in any format)
 *  - kind 'image' -> FileType.custom(['png','jpg','jpeg','webp','svg']) for company logos
 */
export async function pickSingleFile(kind = 'any') {
  try {
    const results = await pick({
      type: kind === 'image' ? [types.images] : [types.allFiles],
    });
    const f = results && results[0];
    if (!f) {
      return null;
    }
    return {
      uri: f.uri,
      name: f.name ?? 'file',
      type: f.type ?? null,
      size: f.size ?? 0,
    };
  } catch (e) {
    if (isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED) {
      return null;
    }
    throw e;
  }
}
