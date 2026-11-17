import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  DeviceEventEmitter,
  Image,
  Linking,
  Modal,
  Platform,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Constants from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SafeAreaView } from "react-native-safe-area-context";
import api from "../services/api";
import {
  isNewerVersion,
  validStoreRelease,
} from "../services/appVersion";
import { installedVersion } from "../services/installedAppVersion";
import { useAuth } from "../context/AuthContext";
export default function AppUpdateReminder({
  children,
}: {
  children?: React.ReactNode;
}) {
  const { user } = useAuth();
  const identity = String(
    user?.id || user?.userId || user?.sub || "signed-out",
  );
  const preview = String(
    Constants.expoConfig?.ios?.bundleIdentifier ||
      Constants.expoConfig?.android?.package ||
      "",
  ).endsWith(".preview");
  const skip =
    Platform.OS === "web" || Constants.appOwnership === "expo" || preview;
  const [release, setRelease] = useState<any>(null),
    [checking, setChecking] = useState(!skip),
    [error, setError] = useState("");
  const generation = useRef(0),
    mounted = useRef(true);
  const check = useCallback(async () => {
    if (skip) return;
    const version = ++generation.current;
    setChecking(true);
    setError("");
    const key = "required-app-release:" + Platform.OS;
    let cached: any = null;
    try {
      const saved = JSON.parse((await AsyncStorage.getItem(key)) || "null");
      if (validStoreRelease(saved, Platform.OS)) cached = saved;
    } catch {}
    if (!mounted.current || version !== generation.current) return;
    if (cached) {
      setRelease((known: any) =>
        known && isNewerVersion(known.version, cached.version) ? known : cached,
      );
    }
    try {
      const { data } = await api.get("/mobile-release", {
        params: { platform: Platform.OS },
        timeout: 10000,
      });
      if (data?.release && !validStoreRelease(data.release, Platform.OS))
        throw Error("Invalid release metadata");
      const current = validStoreRelease(data?.release, Platform.OS)
        ? data.release
        : null;
      const chosen =
        cached && (!current || isNewerVersion(cached.version, current.version))
          ? cached
          : current;
      if (!mounted.current || version !== generation.current) return;
      if (chosen) {
        setRelease((known: any) =>
          known && isNewerVersion(known.version, chosen.version) ? known : chosen,
        );
        void AsyncStorage.setItem(key, JSON.stringify(chosen)).catch(() => {});
      }
    } catch {
      // Keep any known requirement. A failed check alone never covers the app.
    } finally {
      if (mounted.current && version === generation.current) setChecking(false);
    }
  }, [skip]);
  useEffect(() => {
    mounted.current = true;
    void check();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void check();
    });
    const event = DeviceEventEmitter.addListener(
      "app:update-check",
      () => void check(),
    );
    const timer = setInterval(
      () => {
        if (AppState.currentState === "active") void check();
      },
      60 * 60 * 1000,
    );
    return () => {
      mounted.current = false;
      generation.current++;
      sub.remove();
      event.remove();
      clearInterval(timer);
    };
  }, [check, identity]);
  const required =
    !!release && isNewerVersion(release.version, installedVersion());
  const visible = !skip && required;
  return (
    <View style={{ flex: 1 }}>
      {children}
      <Modal
        visible={visible}
        animationType="fade"
        presentationStyle="fullScreen"
        onRequestClose={() => {}}
      >
        <SafeAreaView
          accessibilityViewIsModal
          style={{
            flex: 1,
            backgroundColor: "#080D1B",
            justifyContent: "center",
            padding: 28,
          }}
        >
          <View style={{ gap: 20 }}>
            <Image
              source={require("../../assets/logo.png")}
              resizeMode="contain"
              style={{
                width: 80,
                height: 80,
                borderRadius: 20,
                backgroundColor: "#fff",
              }}
            />
            <Text
              style={{
                color: "#A5B4FC",
                fontSize: 12,
                fontWeight: "800",
                letterSpacing: 1.5,
              }}
            >
              UNITED LINK GROUP
            </Text>
            <Text
              accessibilityRole="header"
              style={{ color: "#F8FAFC", fontSize: 30, fontWeight: "800" }}
            >
              Update required
            </Text>
            <Text style={{ color: "#A7B4CE", fontSize: 16, lineHeight: 25 }}>
              Version {release?.version} is available. Update United Link Group
              to continue using the app.
            </Text>
            <Text style={{ color: "#8190AA", fontSize: 13 }}>
              Your version {installedVersion()}
            </Text>
            {checking && <ActivityIndicator color="#A5B4FC" />}
            {required && (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() =>
                  void Linking.openURL(release.url).catch(() =>
                    setError(
                      "Unable to open the app store. Please open it manually and search for United Link Group.",
                    ),
                  )
                }
                style={{
                  backgroundColor: "#4F46E5",
                  borderRadius: 14,
                  padding: 18,
                  alignItems: "center",
                }}
              >
                <Text
                  style={{ color: "#fff", fontSize: 16, fontWeight: "800" }}
                >
                  Update app
                </Text>
              </TouchableOpacity>
            )}
            {!checking && (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => void check()}
                style={{
                  borderWidth: 1,
                  borderColor: "#334155",
                  borderRadius: 14,
                  padding: 16,
                  alignItems: "center",
                }}
              >
                <Text style={{ color: "#C4B5FD", fontWeight: "700" }}>
                  Check again
                </Text>
              </TouchableOpacity>
            )}
            {!!error && (
              <Text accessibilityRole="alert" style={{ color: "#FDA4AF" }}>
                {error}
              </Text>
            )}
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}
