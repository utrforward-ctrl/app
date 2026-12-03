// Install startup diagnostics before Router imports the application modules.
require("./utils/startup").installStartupDiagnostics();
// Expected retry and development-connection notices must not cover controls.
// Keep console output and all other warnings/errors available for diagnosis.
require("react-native").LogBox.ignoreLogs([
  "Синхронизация карточек отложена до восстановления соединения",
  "История повторений ожидает синхронизации",
  "Cannot connect to Expo CLI.",
]);
require("expo-router/entry");