import * as AuthSession from "expo-auth-session";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { NativeModules, Platform } from "react-native";

// Expo Go ignores the app's custom scheme. Preserve HTTPS when returning from
// the browser, otherwise exp:// sends HTTP to the proxy's HTTPS port.
export function makeOAuthRedirectUri(): string {
  if (Platform.OS === "web" || Constants.executionEnvironment !== ExecutionEnvironment.StoreClient) {
    return AuthSession.makeRedirectUri({ scheme: "mobile" });
  }

  const source = NativeModules.SourceCode;
  const scriptURL = source?.getConstants?.().scriptURL ?? source?.scriptURL;
  const secure = /^https:\/\//i.test(scriptURL ?? "") || /^exps:\/\//i.test(Constants.linkingUri ?? "");
  return AuthSession.makeRedirectUri({ scheme: secure ? "exps" : "exp" });
}