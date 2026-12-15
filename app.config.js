/**
 * App config that stays honest about what is configured.
 *
 * `app.json` holds everything static. This file adds the over-the-air update
 * block only when an update server URL is provided: `expo-updates` pointed at a
 * server that does not exist would make every launch wait on a request that
 * cannot succeed, so with no URL the updater is switched off instead.
 *
 * `runtimeVersion` in app.json already follows `appVersion`, which is what an
 * update server matches against: an update built for 1.0.0 never lands on a
 * 1.1.0 binary.
 */
module.exports = ({ config }) => {
  const updatesUrl = (process.env.EXPO_UPDATES_URL ?? '').trim();

  return {
    ...config,
    updates: updatesUrl
      ? {
          url: updatesUrl,
          enabled: true,
          checkAutomatically: 'ON_LOAD',
          fallbackToCacheTimeout: 0,
        }
      : { enabled: false },
  };
};
