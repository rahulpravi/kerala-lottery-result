const { withAppBuildGradle, withGradleProperties } = require('expo/config-plugins');

/**
 * Config plugin to minimize Android release APK size:
 * 1. Restrict native architectures to arm64-v8a in gradle.properties.
 * 2. Compress native .so libraries inside the APK via useLegacyPackaging = true.
 */
function withSmallApk(config) {
  config = withGradleProperties(config, (cfg) => {
    cfg.modResults = cfg.modResults.filter(
      (item) => !(item.type === 'property' && item.key === 'reactNativeArchitectures')
    );
    cfg.modResults.push({
      type: 'property',
      key: 'reactNativeArchitectures',
      value: 'arm64-v8a',
    });
    return cfg;
  });

  config = withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      return cfg;
    }

    let contents = cfg.modResults.contents;
    if (contents.includes('useLegacyPackaging')) {
      return cfg;
    }

    if (contents.includes('packagingOptions {')) {
      contents = contents.replace(
        'packagingOptions {',
        `packagingOptions {\n        jniLibs {\n            useLegacyPackaging = true\n        }`
      );
    } else {
      contents = contents.replace(
        /android\s*\{/,
        `android {\n    packagingOptions {\n        jniLibs {\n            useLegacyPackaging = true\n        }\n    }`
      );
    }

    cfg.modResults.contents = contents;
    return cfg;
  });

  return config;
}

module.exports = withSmallApk;
