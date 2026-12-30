module.exports = {
  preset: 'jest-expo',
  resolver: 'react-native-reanimated/jest/resolver.js',
  setupFiles: ['<rootDir>/jest.setup.js'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^expo-sqlite$': '<rootDir>/jest.sqlite-shim.js',
  },
  testPathIgnorePatterns: ['/node_modules/'],
};
