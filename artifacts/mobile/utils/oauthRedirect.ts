import * as AuthSession from "expo-auth-session";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { NativeModules, Platform } from "react-native";

// Expo Go ignores the app's custom scheme. Preserve HTTPS when returning from
// the browser, otherwise exp:// sends HTTP to the proxy's HTTPS port.
export function makeOAuthRedirectUri(): string {
  if (Platform.OS === "web") {
    return AuthSession.makeRedirectUri({ scheme: "mobile" });
  }

  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    const source = NativeModules.SourceCode;
    const scriptURL = source?.getConstants?.().scriptURL ?? source?.scriptURL;
    const secure = /^https:\/\//i.test(scriptURL ?? "") || /^exps:\/\//i.test(Constants.linkingUri ?? "");
    return AuthSession.makeRedirectUri({ scheme: secure ? "exps" : "exp" });
  }

  // Standalone build: Clerk needs the deep link WITH a path. A bare "mobile://"
  // closes the browser tab without delivering the OAuth callback, so the
  // sign-in would loop back to the sign-in screen.
  return "mobile://sso-callback";
}
