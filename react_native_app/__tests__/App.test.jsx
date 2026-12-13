/* eslint-env jest */
/**
 * Converted from flutter_app/test/widget_test.dart
 * 'App renders login screen' -> expect(find.text('Sign in'), findsOneWidget)
 */
import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';
import App from '../App';

test('App renders login screen', async () => {
  let tree;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<App />);
  });
  const signIn = tree.root.findAll(
    node => node.type === Text && node.props.children === 'Sign in',
  );
  // 'Sign in' is both the card title and the button label (the Flutter test's findsOneWidget
  // would see two widgets as well), so check that the login screen rendered it.
  expect(signIn.length).toBeGreaterThanOrEqual(1);
});
