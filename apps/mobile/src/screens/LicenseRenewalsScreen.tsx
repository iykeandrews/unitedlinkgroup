import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import api from "../services/api";
export default function LicenseRenewalsScreen() {
  const navigation = useNavigation<any>();
  const [rows, setRows] = useState<any[]>([]),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [query, setQuery] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const r = await api.get("/employees/qualifications/expiring");
      setRows(
        (r.data || [])
          .filter((q: any) => q.type === "LICENSE" && q.expiryDate)
          .sort(
            (a: any, b: any) =>
              Date.parse(a.expiryDate) - Date.parse(b.expiryDate),
          ),
      );
    } catch {
      setError("Unable to load license renewals. Pull down to retry.");
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  const visible = rows.filter((q) =>
    [q.name, q.employee?.firstName, q.employee?.lastName]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: "#050816" }}
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={load} />
        }
      >
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={{ color: "#a5b4fc" }}>‹ Dashboard</Text>
        </TouchableOpacity>
        <Text style={{ fontSize: 28, fontWeight: "800", color: "#e8eef9" }}>
          License renewals
        </Text>
        <Text style={{ color: "#b6c4de", lineHeight: 22 }}>
          Expired licenses and renewals due within 90 days. Daily reminders are
          delivered through notifications.
        </Text>
        <View
          style={{ backgroundColor: "#101b35", padding: 20, borderRadius: 18 }}
        >
          <Text style={{ color: "#fff", fontSize: 26, fontWeight: "800" }}>
            {rows.length}
          </Text>
          <Text style={{ color: "#b6c4de" }}>Licenses requiring attention</Text>
        </View>
        <TextInput
          accessibilityLabel="Search license renewals"
          value={query}
          onChangeText={setQuery}
          placeholder="Search officer or license"
          placeholderTextColor="#94a3b8"
          style={{
            color: "#fff",
            padding: 15,
            borderWidth: 1,
            borderColor: "#334155",
            borderRadius: 12,
          }}
        />
        {!!error && (
          <Text accessibilityRole="alert" style={{ color: "#fda4af" }}>
            {error}
          </Text>
        )}
        {loading && !rows.length && <ActivityIndicator />}
        {visible.map((q) => {
          const days = Math.ceil(
            (Date.parse(q.expiryDate) - Date.now()) / 86400000,
          );
          return (
            <View
              key={q.id}
              style={{
                backgroundColor: "#101b35",
                borderRadius: 18,
                padding: 20,
                gap: 8,
                borderLeftWidth: 4,
                borderLeftColor: days < 0 ? "#fb7185" : "#fbbf24",
              }}
            >
              <Text
                style={{ color: "#e8eef9", fontSize: 18, fontWeight: "800" }}
              >
                {[q.employee?.firstName, q.employee?.lastName]
                  .filter(Boolean)
                  .join(" ") || "My license"}
              </Text>
              <Text style={{ color: "#b6c4de" }}>{q.name}</Text>
              <Text
                style={{
                  color: days < 0 ? "#fda4af" : "#fcd34d",
                  fontWeight: "700",
                }}
              >
                {days < 0
                  ? "Expired"
                  : days === 0
                    ? "Expires today"
                    : days + " days remaining"}{" "}
                ·{" "}
                {new Date(q.expiryDate).toLocaleDateString("en-US", {
                  timeZone: "UTC", month: "2-digit", day: "2-digit", year: "numeric",
                })}
              </Text>
            </View>
          );
        })}
        {!loading && !error && !visible.length && (
          <Text style={{ color: "#b6c4de" }}>
            No license renewals match your search.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
