/* global jest */
// Native module mocks so components can render under Jest (no device needed).

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map();
  const storage = {
    getItem: async key => (store.has(key) ? store.get(key) : null),
    setItem: async (key, value) => {
      store.set(key, value);
    },
    removeItem: async key => {
      store.delete(key);
    },
    clear: async () => store.clear(),
  };
  return {
    __esModule: true,
    default: storage,
    createAsyncStorage: () => storage,
  };
});

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

jest.mock('@react-native-documents/picker', () => ({
  pick: jest.fn(async () => {
    const err = new Error('User canceled');
    err.code = 'OPERATION_CANCELED';
    throw err;
  }),
  types: { allFiles: '*/*', images: 'image/*' },
  errorCodes: { OPERATION_CANCELED: 'OPERATION_CANCELED' },
  isErrorWithCode: e => !!(e && e.code),
}));
