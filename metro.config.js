const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname, { isCSSEnabled: true });

// `expo-sqlite` ships its web build as a WebAssembly module loaded from a worker.
// Metro does not treat `.wasm` as an asset by default, so `expo export --platform
// web` fails to resolve it without this line.
config.resolver.assetExts.push('wasm');

module.exports = withNativeWind(config, { input: './global.css' });
