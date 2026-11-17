import * as Application from "expo-application";
import Constants from "expo-constants";
export function installedVersion(): string {
  return String(Application.nativeApplicationVersion || (Constants.appOwnership === "expo" ? Constants.expoConfig?.version : null) || "0.0.0");
}
