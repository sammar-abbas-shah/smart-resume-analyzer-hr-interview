module.exports = {
  root: true,
  extends: '@react-native',
  rules: {
    // Screens mirror the Flutter widgets' inline TextStyle/BoxDecoration values one-to-one.
    'react-native/no-inline-styles': 'off',
  },
};
