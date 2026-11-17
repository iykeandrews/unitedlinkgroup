import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";
const money = (v: number) => "$" + Number(v || 0).toFixed(2);
const stamp = (v: string) =>
  v
    ? new Date(v).toLocaleString("en-US", {
        timeZone: "America/New_York",
        month: "2-digit",
        day: "2-digit",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";
const day = (v: string) =>
  v ? new Date(v).toLocaleDateString("en-US", { timeZone: "UTC" }) : "—";
const ink = "#e8eef9",
  muted = "#b6c4de",
  panel = "#101b35";
export default function FlexPayScreen() {
  const navigation = useNavigation<any>(),
    { user } = useAuth(),
    lock = useRef(false),
    generation = useRef(0);
  const [rows, setRows] = useState<any[]>([]),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [expanded, setExpanded] = useState(""),
    [query, setQuery] = useState("");
  const [summary, setSummary] = useState<any>(null);
  const load = useCallback(async () => {
    const v = ++generation.current;
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/flex-pay");
      if (v === generation.current) {
        setRows(data.rows);
        setSummary(data.summary);
      }
    } catch (e: any) {
      if (v === generation.current)
        setError(
          e.response?.data?.message ||
            "Unable to load Flex Pay. Pull down to retry.",
        );
    } finally {
      if (v === generation.current) setLoading(false);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        generation.current++;
      };
    }, [load]),
  );
  const respond = async (id: string, decision: string) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await api.patch("/flex-pay/" + id + "/respond", { decision });
      await load();
      Alert.alert(
        decision === "ACCEPT" ? "Agreement accepted" : "Offer declined",
        decision === "ACCEPT"
          ? "Your administrator can record payment after your emergency-shift attendance is completed and approved."
          : "Your response is recorded. Contact scheduling to confirm any assignment changes.",
      );
    } catch (e: any) {
      Alert.alert(
        "Unable to respond",
        String(e.response?.data?.message || "Please retry."),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const balance = summary?.balance ?? rows.reduce((n, r) => n + r.balance, 0),
    offers =
      summary?.offered ?? rows.filter((r) => r.status === "OFFERED").length;
  const [page, setPage] = useState(1);
  useEffect(() => {
    setPage(1);
  }, [query]);
  const filteredRows = rows.filter((r) =>
    [
      r.shift?.location?.name,
      r.employee?.firstName,
      r.employee?.lastName,
      r.paymentReference,
    ]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / 10));
  const currentPage = Math.min(page, pageCount);
  const pageRows = filteredRows.slice((currentPage - 1) * 10, currentPage * 10);
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: "#050816" }}
    >
      <ScrollView
        contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={load} />
        }
      >
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={{ color: "#a5b4fc" }}>‹ Dashboard</Text>
        </TouchableOpacity>
        <View
          style={{
            padding: 22,
            backgroundColor: "#22215b",
            borderRadius: 22,
            gap: 10,
          }}
        >
          <Ionicons name="flash-outline" size={26} color="#c4b5fd" />
          <Text style={{ fontSize: 29, fontWeight: "800", color: ink }}>
            Flex Pay
          </Text>
          <Text style={{ color: "#d8dafa", lineHeight: 22 }}>
            Emergency coverage. Clear agreement. Payment after completed work.
          </Text>
        </View>
        <View style={{ flexDirection: "row", gap: 12 }}>
          <View
            style={{
              flex: 1,
              backgroundColor: panel,
              padding: 18,
              borderRadius: 18,
            }}
          >
            <Text style={{ color: muted, fontSize: 12 }}>
              AWAITING AGREEMENT
            </Text>
            <Text
              style={{
                color: ink,
                fontSize: 27,
                fontWeight: "800",
                marginTop: 8,
              }}
            >
              {offers}
            </Text>
          </View>
          <View
            style={{
              flex: 1,
              backgroundColor: panel,
              padding: 18,
              borderRadius: 18,
            }}
          >
            <Text style={{ color: muted, fontSize: 12 }}>
              PAYROLL OFFSET BALANCE
            </Text>
            <Text
              style={{
                color: ink,
                fontSize: 25,
                fontWeight: "800",
                marginTop: 8,
              }}
            >
              {money(balance)}
            </Text>
          </View>
        </View>
        <View
          style={{
            padding: 18,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: "#334155",
          }}
        >
          <Text style={{ color: muted, lineHeight: 22 }}>
            Payments are made outside the app after completed, approved
            attendance. Emergency-shift wages stay in gross pay for taxes. Flex
            Pay already received is deducted from regular net pay so it is not
            paid twice. Any uncovered balance carries forward.
          </Text>
        </View>
        <TextInput
          accessibilityLabel="Search Flex Pay agreements"
          value={query}
          onChangeText={setQuery}
          placeholder="Search site, officer or reference"
          placeholderTextColor="#94a3b8"
          style={{
            color: ink,
            padding: 15,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: "#334155",
          }}
        />
        {!!error && (
          <Text accessibilityRole="alert" style={{ color: "#fda4af" }}>
            {error}
          </Text>
        )}
        {loading && !rows.length && <ActivityIndicator />}
        <Text style={{ color: ink, fontSize: 20, fontWeight: "800" }}>
          Recent agreements
        </Text>
        {pageRows.map((r) => (
          <View
            key={r.id}
            style={{
              backgroundColor: panel,
              padding: 20,
              borderRadius: 20,
              gap: 12,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                gap: 10,
              }}
            >
              <Text style={{ color: ink, fontSize: 24, fontWeight: "800" }}>
                {money(r.amount)}
              </Text>
              <Text
                style={{
                  color: ["PAID", "RECONCILED"].includes(r.status)
                    ? "#6ee7b7"
                    : "#c4b5fd",
                  fontWeight: "800",
                  fontSize: 12,
                  paddingTop: 7,
                }}
              >
                {r.status}
              </Text>
            </View>
            <Text style={{ color: ink, fontWeight: "800", fontSize: 17 }}>
              {r.shift?.location?.name || "Emergency shift"}
            </Text>
            <Text style={{ color: muted, lineHeight: 21 }}>
              {[r.employee?.firstName, r.employee?.lastName]
                .filter(Boolean)
                .join(" ")}
              {"\n"}
              {stamp(r.shiftStart)} – {stamp(r.shiftEnd)}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ expanded: expanded === r.id }}
              onPress={() => setExpanded(expanded === r.id ? "" : r.id)}
            >
              <Text
                style={{
                  color: "#a5b4fc",
                  paddingVertical: 9,
                  fontWeight: "700",
                }}
              >
                {expanded === r.id
                  ? "Hide details ↑"
                  : "View agreement & payment →"}
              </Text>
            </TouchableOpacity>
            {expanded === r.id && (
              <>
                <Text style={{ color: muted, lineHeight: 22 }}>{r.reason}</Text>
                <Text style={{ color: muted }}>
                  Accepted: {stamp(r.acceptedAt)}
                </Text>
                <Text style={{ color: muted }}>
                  Payment recorded: {stamp(r.paidAt)}
                </Text>
                <Text style={{ color: muted }}>
                  Method:{" "}
                  {r.paymentMethod?.replace(/_/g, " ") || "Not recorded"}
                  {"\n"}Reference: {r.paymentReference || "Not recorded"}
                </Text>
                <Text style={{ color: ink, fontWeight: "800" }}>
                  Awaiting payroll offset: {money(r.balance)}
                </Text>
                {r.reconciliations?.map((x: any) => (
                  <View
                    key={x.id}
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      backgroundColor: "#1d3048",
                    }}
                  >
                    <Text style={{ color: "#6ee7b7", fontWeight: "700" }}>
                      {money(x.amount)} deducted from net pay
                    </Text>
                    <Text style={{ color: muted, marginTop: 5 }}>
                      Payroll date: {day(x.payroll.payDate)}
                    </Text>
                  </View>
                ))}
                {r.status === "OFFERED" &&
                  r.employeeId === user?.employeeId && (
                    <View style={{ gap: 12, paddingTop: 10 }}>
                      <Text style={{ color: muted, lineHeight: 22 }}>
                        I agree to cover this assignment and receive{" "}
                        {money(r.amount)} after completing it. This is an
                        advance deducted from regular net pay; emergency-shift
                        earnings remain in gross wages.
                      </Text>
                      <TouchableOpacity
                        disabled={busy}
                        onPress={() =>
                          Alert.alert(
                            "Accept Flex Pay terms",
                            "Confirm the assignment, amount and payroll deduction terms shown above.",
                            [
                              { text: "Cancel", style: "cancel" },
                              {
                                text: "Accept terms",
                                onPress: () => respond(r.id, "ACCEPT"),
                              },
                            ],
                          )
                        }
                        style={{
                          backgroundColor: "#4f46e5",
                          borderRadius: 12,
                          padding: 16,
                          opacity: busy ? 0.5 : 1,
                        }}
                      >
                        <Text
                          style={{
                            color: "#fff",
                            fontWeight: "800",
                            textAlign: "center",
                          }}
                        >
                          Accept terms
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        disabled={busy}
                        onPress={() =>
                          Alert.alert(
                            "Decline offer",
                            "Declining this payment offer does not automatically remove your calendar assignment. Confirm coverage with scheduling.",
                            [
                              { text: "Cancel", style: "cancel" },
                              {
                                text: "Decline",
                                onPress: () => respond(r.id, "DECLINE"),
                              },
                            ],
                          )
                        }
                        style={{ padding: 14 }}
                      >
                        <Text
                          style={{
                            color: "#b6c4de",
                            fontWeight: "700",
                            textAlign: "center",
                          }}
                        >
                          Decline offer
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
              </>
            )}
          </View>
        ))}
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <TouchableOpacity
            accessibilityRole="button"
            disabled={currentPage === 1 || loading}
            onPress={() => {
              setPage(currentPage - 1);
              setExpanded("");
            }}
            style={{
              padding: 12,
              borderRadius: 10,
              backgroundColor: panel,
              opacity: currentPage === 1 ? 0.4 : 1,
            }}
          >
            <Text style={{ color: ink }}>Previous</Text>
          </TouchableOpacity>
          <Text style={{ color: muted, fontSize: 12 }}>
            Page {currentPage} of {pageCount}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={currentPage === pageCount || loading}
            onPress={() => {
              setPage(currentPage + 1);
              setExpanded("");
            }}
            style={{
              padding: 12,
              borderRadius: 10,
              backgroundColor: panel,
              opacity: currentPage === pageCount ? 0.4 : 1,
            }}
          >
            <Text style={{ color: ink }}>Next</Text>
          </TouchableOpacity>
        </View>
        {!loading && !filteredRows.length && !error && (
          <View style={{ padding: 28, alignItems: "center", gap: 12 }}>
            <Ionicons name="flash-outline" size={36} color="#64748b" />
            <Text style={{ color: muted, textAlign: "center" }}>
              No Flex Pay agreements yet. Your administrator will send an offer
              when emergency coverage is needed.
            </Text>
          </View>
        )}
        <Text style={{ color: "#64748b", fontSize: 12 }}>
          10 agreements per page, from the latest 500. Payment records and
          payroll history are retained.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
