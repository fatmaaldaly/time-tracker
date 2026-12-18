// Expo's default config already handles the npm workspace (packages/shared is resolved from the
// repo root). NativeWind compiles global.css; inlineRem keeps 1rem = 16px as React Native Reusables expects.
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

module.exports = withNativeWind(config, { input: "./global.css", inlineRem: 16 });
