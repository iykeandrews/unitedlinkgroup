import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { nextPaycheck, payDateLabel } from "../services/paySchedule";
export default function FieldOperationsPanel() {
  const navigation = useNavigation<any>(),
    pay = nextPaycheck();
  return (
    <View style={{ gap: 14, marginBottom: 20 }}>
      <View
        style={{
          backgroundColor: "#101b35",
          padding: 20,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: "#263652",
        }}
      >
        <Text
          style={{
            color: "#a5b4fc",
            fontWeight: "700",
            fontSize: 12,
            letterSpacing: 1,
          }}
        >
          NEXT SCHEDULED PAYCHECK
        </Text>
        <Text
          style={{
            color: "#fff",
            fontSize: 23,
            fontWeight: "800",
            marginTop: 8,
          }}
        >
          On or before {payDateLabel(pay.due)}
        </Text>
        <Text style={{ color: "#b6c4de", marginTop: 8 }}>
          Work period: {payDateLabel(pay.start)} – {payDateLabel(pay.end)}
        </Text>
        <Text style={{ color: "#94a3b8", lineHeight: 20, marginTop: 10 }}>
          Payment deadline for this work period. Your payslip confirms payment.
        </Text>
      </View>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={() => navigation.navigate("OfficerAssessments")}
        style={{ backgroundColor: "#19243b", padding: 18, borderRadius: 16 }}
      >
        <Text style={{ color: "#e8eef9", fontSize: 16, fontWeight: "800" }}>
          Officer assessments & scores
        </Text>
        <Text style={{ color: "#b6c4de", marginTop: 6 }}>
          View feedback, coaching and site inspections →
        </Text>
      </TouchableOpacity>
    </View>
  );
}
