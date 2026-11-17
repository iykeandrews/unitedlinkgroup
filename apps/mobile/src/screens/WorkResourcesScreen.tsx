import React from "react";
import {
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
export default function WorkResourcesScreen({ navigation }: any) {
  const entries = [
    {
      kind: "sop",
      icon: "shield-checkmark-outline",
      title: "Standard operating procedures",
      subtitle:
        "Post standards, responsibilities and approved company procedures.",
      label: "PROCEDURES",
    },
    {
      kind: "announcements",
      icon: "megaphone-outline",
      title: "Company announcements",
      subtitle:
        "Read company notices, operational updates and important messages.",
      label: "COMPANY UPDATES",
    },
  ];
  return (
    <SafeAreaView edges={["top"]} style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => navigation.goBack()}
          style={styles.back}
        >
          <Ionicons name="chevron-back" size={20} color="#A5B4FC" />
          <Text style={styles.backText}>Profile</Text>
        </TouchableOpacity>
        <View style={styles.hero}>
          <View style={styles.icon}>
            <Ionicons name="library-outline" size={30} color="#C4B5FD" />
          </View>
          <Text style={styles.eyebrow}>YOUR WORKPLACE LIBRARY</Text>
          <Text style={styles.title}>Work resources</Text>
          <Text style={styles.subtitle}>
            The guidance and updates you need to stay informed and prepared for
            every shift.
          </Text>
        </View>
        <Text style={styles.section}>Browse resources</Text>
        {entries.map((entry) => (
          <TouchableOpacity
            key={entry.kind}
            accessibilityRole="button"
            onPress={() =>
              navigation.navigate("Information", { kind: entry.kind })
            }
            style={styles.card}
          >
            <View style={styles.row}>
              <View style={styles.icon}>
                <Ionicons name={entry.icon as any} size={24} color="#A5B4FC" />
              </View>
              <Ionicons name="arrow-forward" size={22} color="#94A3B8" />
            </View>
            <Text style={styles.eyebrow}>{entry.label}</Text>
            <Text style={styles.cardTitle}>{entry.title}</Text>
            <Text style={styles.subtitle}>{entry.subtitle}</Text>
            <Text style={styles.action}>Browse library →</Text>
          </TouchableOpacity>
        ))}
        <View style={styles.note}>
          <Ionicons
            name="information-circle-outline"
            size={20}
            color="#94A3B8"
          />
          <Text style={styles.noteText}>
            Resources are published by your administrator. Open a resource to
            read its full details or share an available attachment.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#080D1B" },
  content: { padding: 20, paddingBottom: 30, gap: 18 },
  back: { flexDirection: "row", alignItems: "center", gap: 4 },
  backText: { color: "#A5B4FC", fontWeight: "600" },
  hero: { paddingVertical: 8, gap: 12 },
  icon: {
    width: 50,
    height: 50,
    borderRadius: 15,
    backgroundColor: "#202546",
    alignItems: "center",
    justifyContent: "center",
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.5,
    color: "#A5B4FC",
  },
  title: { fontSize: 30, fontWeight: "800", color: "#F8FAFC" },
  subtitle: { fontSize: 14, lineHeight: 22, color: "#A5B4CB" },
  section: { fontSize: 18, fontWeight: "700", color: "#F8FAFC", marginTop: 6 },
  card: {
    padding: 20,
    gap: 12,
    backgroundColor: "#121B2E",
    borderWidth: 1,
    borderColor: "#26334D",
    borderRadius: 20,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardTitle: { color: "#F8FAFC", fontSize: 20, fontWeight: "700" },
  action: { color: "#C4B5FD", fontSize: 13, fontWeight: "700", marginTop: 4 },
  note: { flexDirection: "row", gap: 10, padding: 4 },
  noteText: { flex: 1, color: "#8190AA", fontSize: 12, lineHeight: 19 },
});
