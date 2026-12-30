// Jest environment setup for pure domain/logic tests. Device-only repositories
// are exercised against the in-memory SQLite shim in jest.sqlite-shim.js.
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
require('react-native-gesture-handler/jestSetup');
