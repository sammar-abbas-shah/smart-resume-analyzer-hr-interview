module.exports = {
  preset: '@react-native/jest-preset',
  // The preset only transforms .js/.ts/.tsx — this app is written in .jsx
  transform: {
    '^.+\\.jsx$': 'babel-jest',
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-native-async-storage|@react-native-documents|@react-native-vector-icons)/)',
  ],
  // The preset's resolver ignores package "exports", so map the icon subpath explicitly
  moduleNameMapper: {
    '^@react-native-vector-icons/material-icons/static$':
      '<rootDir>/node_modules/@react-native-vector-icons/material-icons/lib/module/static.js',
  },
  setupFiles: ['<rootDir>/jest.setup.js'],
};
