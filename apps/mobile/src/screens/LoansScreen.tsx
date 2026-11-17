import React, { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
const money = (n: number) => "$" + Number(n || 0).toFixed(2);
const date = (s: string) =>
  s?.split("-").slice(1).concat(s.slice(0, 4)).join("/");
export default function LoansScreen() {
  const navigation = useNavigation<any>(),
    lock = useRef(false);
  const [rows, setRows] = useState<any[]>([]),
    [limit, setLimit] = useState<any>(null),
    [loading, setLoading] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [amount, setAmount] = useState(""),
    [reason, setReason] = useState(""),
    [term, setTerm] = useState("1"),
    [nextPay, setNextPay] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [a, b] = await Promise.all([
        api.get("/loans/my-loans"),
        api.get("/loans/eligibility"),
      ]);
      setRows(a.data);
      setLimit(b.data);
    } catch (e: any) {
      setLimit(null);
      setError(
        String(
          e.response?.data?.message ||
            "Unable to load loans. Pull down to retry.",
        ),
      );
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  const submit = async () => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await api.post("/loans", {
        amount: Number(amount),
        termMonths: nextPay ? 0 : Number(term),
        repaymentOption: nextPay ? "NEXT_PAY" : "INSTALLMENTS",
        reason,
      });
      setAmount("");
      setReason("");
      await load();
      Alert.alert(
        "Request submitted",
        "Your administrator will review the request and repayment terms.",
      );
    } catch (e: any) {
      Alert.alert(
        "Unable to request loan",
        String(e.response?.data?.message || "Please try again."),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: "#050816" }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={load} />
        }
      >
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={{ color: "#a5b4fc" }}>‹ Dashboard</Text>
        </TouchableOpacity>
        <Text style={{ color: "#e8eef9", fontSize: 28, fontWeight: "800" }}>
          Loans & repayments
        </Text>
        <Text style={{ color: "#b6c4de", lineHeight: 22 }}>
          Request up to 10% of earnings from approved unpaid work. Your request
          is subject to administrator approval.
        </Text>
        {!!error && (
          <Text accessibilityRole="alert" style={{ color: "#fda4af" }}>
            {error}
          </Text>
        )}
        {loading && !limit && <ActivityIndicator />}
        {limit && (
          <View
            style={{
              backgroundColor: "#101b35",
              padding: 20,
              borderRadius: 18,
              gap: 10,
            }}
          >
            <Text style={{ color: "#b6c4de" }}>Available to request</Text>
            <Text style={{ color: "#fff", fontSize: 32, fontWeight: "800" }}>
              {money(limit.maximumAmount)}
            </Text>
            <Text style={{ color: "#b6c4de" }}>
              {date(limit.periodStart)} – {date(limit.periodEnd)}
            </Text>
            <Text style={{ color: "#b6c4de" }}>
              {limit.approvedUnpaidHours} approved unpaid hours ·{" "}
              {money(limit.unpaidGross)} earnings
            </Text>
            <Text style={{ color: "#94a3b8" }}>
              Limit: 10% of approved unpaid earnings.
            </Text>
            <Text style={{ color: "#94a3b8" }}>
              Outstanding requests / balances: {money(limit.reserved)}
            </Text>
          </View>
        )}
        <View
          style={{
            backgroundColor: "#101b35",
            padding: 20,
            borderRadius: 18,
            gap: 14,
          }}
        >
          <Text style={{ color: "#fff", fontSize: 20, fontWeight: "800" }}>
            New request
          </Text>
          <Text style={{ color: "#b6c4de" }}>Loan amount ($)</Text>
          <TextInput
            accessibilityLabel="Loan amount"
            keyboardType="decimal-pad"
            value={amount}
            onChangeText={setAmount}
            placeholder="0.00"
            placeholderTextColor="#94a3b8"
            style={{
              color: "#fff",
              borderWidth: 1,
              borderColor: "#475569",
              padding: 14,
              borderRadius: 10,
            }}
          />
          <Text style={{ color: "#b6c4de" }}>Repayment</Text>
          {[
            [true, "100% deduction on next pay"],
            [false, "Pay in installments"],
          ].map(([v, label]) => (
            <TouchableOpacity
              key={String(v)}
              accessibilityRole="radio"
              accessibilityState={{ checked: nextPay === v }}
              onPress={() => setNextPay(v as boolean)}
              style={{
                padding: 14,
                borderWidth: 1,
                borderColor: nextPay === v ? "#818cf8" : "#334155",
                borderRadius: 10,
              }}
            >
              <Text style={{ color: "#e8eef9" }}>
                {nextPay === v ? "●" : "○"} {label}
              </Text>
            </TouchableOpacity>
          ))}
          {!nextPay && (
            <>
              <Text style={{ color: "#b6c4de" }}>Repayment months (1–24)</Text>
              <TextInput
                accessibilityLabel="Repayment months"
                keyboardType="number-pad"
                value={term}
                onChangeText={setTerm}
                style={{
                  color: "#fff",
                  borderWidth: 1,
                  borderColor: "#475569",
                  padding: 14,
                  borderRadius: 10,
                }}
              />
            </>
          )}
          <Text style={{ color: "#b6c4de" }}>Reason</Text>
          <TextInput
            accessibilityLabel="Loan reason"
            multiline
            value={reason}
            onChangeText={setReason}
            maxLength={2000}
            style={{
              color: "#fff",
              borderWidth: 1,
              borderColor: "#475569",
              padding: 14,
              minHeight: 85,
              borderRadius: 10,
            }}
          />
          <Text style={{ color: "#94a3b8", lineHeight: 21 }}>
            {nextPay
              ? "The full approved balance is scheduled for your next payroll. If available net pay is insufficient, the remaining balance carries forward."
              : "Installments are deducted twice monthly, subject to available net pay."}
          </Text>
          <TouchableOpacity
            disabled={
              busy ||
              !limit ||
              Number(amount) <= 0 ||
              Number(amount) > limit.maximumAmount ||
              !Number.isFinite(Number(amount))
            }
            onPress={submit}
            style={{
              padding: 16,
              borderRadius: 12,
              backgroundColor: "#4338ca",
              opacity:
                busy ||
                !limit ||
                !(Number(amount) > 0 && Number(amount) <= limit.maximumAmount)
                  ? 0.45
                  : 1,
            }}
          >
            <Text style={{ color: "#fff", fontWeight: "800" }}>
              {busy ? "Submitting…" : "Request loan"}
            </Text>
          </TouchableOpacity>
        </View>
        <Text style={{ color: "#fff", fontSize: 20, fontWeight: "800" }}>
          Request history
        </Text>
        {rows.map((l) => (
          <View
            key={l.id}
            style={{
              backgroundColor: "#101b35",
              padding: 20,
              borderRadius: 18,
              gap: 8,
            }}
          >
            <Text style={{ color: "#fff", fontSize: 21, fontWeight: "800" }}>
              {money(l.amount)} · {l.status}
            </Text>
            <Text style={{ color: "#b6c4de" }}>
              Balance {money(l.balance)} ·{" "}
              {l.termMonths === 0
                ? "100% on next pay"
                : money(l.perPayPeriodDeduction) + " per paycheck"}
            </Text>
            <Text style={{ color: "#94a3b8" }}>
              {l.reason || "No reason supplied"}
            </Text>
          </View>
        ))}
        {!rows.length && !loading && (
          <Text style={{ color: "#94a3b8" }}>No loan requests yet.</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
