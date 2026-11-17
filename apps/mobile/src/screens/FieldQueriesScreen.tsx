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
import { useFocusEffect } from "@react-navigation/native";
import api from "../services/api";
import ScreenSummary from "../components/ScreenSummary";
const ink = "#F1F5F9",
  muted = "#A5B4CB",
  panel = "#121B2E";
const person = (e: any) =>
  [e?.firstName, e?.lastName].filter(Boolean).join(" ").toUpperCase();
const stamp = (value: string) =>
  value
    ? new Date(value).toLocaleString("en-US", {
        timeZone: "America/New_York",
        month: "2-digit",
        day: "2-digit",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "Not set";
export default function FieldQueriesScreen({ navigation }: any) {
  const [options, setOptions] = useState<any>(null),
    [data, setData] = useState<any>(null),
    [page, setPage] = useState(1),
    [loading, setLoading] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [form, setForm] = useState<any>(null),
    [detail, setDetail] = useState<any>(null),
    [picker, setPicker] = useState<any>(null),
    [search, setSearch] = useState("");
  const lock = useRef(false),
    generation = useRef(0);
  const load = useCallback(async () => {
    const version = ++generation.current;
    setLoading(true);
    setError("");
    try {
      const [config, list] = await Promise.all([
        api.get("/conduct/mobile/options"),
        api.get("/conduct/mobile/queries", { params: { page } }),
      ]);
      if (version !== generation.current) return;
      setOptions(config.data);
      setData(list.data);
    } catch (e: any) {
      if (version === generation.current)
        setError(
          e.response?.data?.message || "Unable to load officer queries.",
        );
    } finally {
      if (version === generation.current) setLoading(false);
    }
  }, [page]);
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        generation.current++;
      };
    }, [load]),
  );
  const button = (
    label: string,
    action: () => void,
    secondary = false,
    disabled = false,
  ) => (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={busy || disabled}
      onPress={action}
      style={{
        padding: 14,
        borderRadius: 12,
        backgroundColor: secondary ? "#26334D" : "#4F46E5",
        opacity: busy || disabled ? 0.4 : 1,
      }}
    >
      <Text
        style={{
          color: ink,
          fontWeight: "700",
          fontSize: 13,
          textAlign: "center",
        }}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
  const open = (record: any) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    api
      .get("/conduct/mobile/queries/" + record.id)
      .then(({ data }) => setDetail(data))
      .catch((e) =>
        Alert.alert(
          "Query",
          e.response?.data?.message || "Unable to load query.",
        ),
      )
      .finally(() => {
        lock.current = false;
        setBusy(false);
      });
  };
  const issue = async (saved?: any) => {
    if (lock.current) return;
    if (
      !saved &&
      (!form.employeeId ||
        form.title.trim().length < 3 ||
        form.description.trim().length < 10)
    )
      return Alert.alert(
        "Complete the query",
        "Select an officer, add a title and provide a detailed, factual account.",
      );
    lock.current = true;
    setBusy(true);
    try {
      const { data: record } = saved
        ? await api.post("/conduct/mobile/queries/" + saved.id + "/issue")
        : await api.post("/conduct/mobile/queries", form);
      setForm(null);
      setDetail(record);
      await load();
      Alert.alert(
        "Query issued",
        "The query is saved in the officer’s record. Linked accounts receive a notification and can respond in the app.",
      );
    } catch (e: any) {
      Alert.alert(
        "Unable to issue",
        e.response?.data?.message ||
          "Please retry. Your submission reference is retained to prevent duplicates.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const choose = (key: string, title: string, items: any[]) =>
    button(
      title,
      () => {
        setSearch("");
        setPicker({ key, title, items });
      },
      true,
    );
  const card = {
    backgroundColor: panel,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#29354D",
    padding: 18,
    gap: 14,
  } as const;
  const field = {
    borderWidth: 1,
    borderColor: "#334155",
    borderRadius: 12,
    padding: 14,
    color: ink,
    backgroundColor: "#0C1426",
    fontSize: 15,
  } as const;
  if (picker)
    return (
      <SafeAreaView
        edges={["top"]}
        style={{ flex: 1, backgroundColor: "#080D1B" }}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 20, gap: 14 }}
        >
          {button("‹ Back to query", () => setPicker(null), true)}
          <Text style={{ color: ink, fontSize: 22, fontWeight: "800" }}>
            {picker.title}
          </Text>
          <TextInput
            autoFocus
            accessibilityLabel="Search query options"
            value={search}
            onChangeText={setSearch}
            placeholder="Search"
            placeholderTextColor={muted}
            style={field}
          />
          {picker.items
            .filter((item: any) =>
              item.label.toLowerCase().includes(search.toLowerCase()),
            )
            .map((item: any) => (
              <TouchableOpacity
                key={item.value}
                accessibilityRole="button"
                onPress={() => {
                  setForm((current: any) => ({
                    ...current,
                    [picker.key]: item.value,
                  }));
                  setPicker(null);
                }}
                style={card}
              >
                <Text style={{ color: ink, fontSize: 16 }}>{item.label}</Text>
              </TouchableOpacity>
            ))}
        </ScrollView>
      </SafeAreaView>
    );
  return (
    <SafeAreaView
      edges={["top", "left", "right"]}
      style={{ flex: 1, backgroundColor: "#080D1B" }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 20, paddingBottom: 32, gap: 18 }}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={load}
            tintColor="#A5B4FC"
          />
        }
      >
        <TouchableOpacity
          disabled={busy}
          onPress={() => {
            if (form || detail) {
              setForm(null);
              setDetail(null);
            } else navigation.goBack();
          }}
        >
          <Text style={{ color: "#A5B4FC", fontWeight: "700" }}>
            ‹ {form || detail ? "Officer queries" : "Back"}
          </Text>
        </TouchableOpacity>
        <Text style={{ color: ink, fontSize: 28, fontWeight: "800" }}>
          Officer queries
        </Text>
        <Text style={{ color: muted, lineHeight: 22 }}>
          Issue a formal request for an officer’s account of an event. Keep the
          facts, response deadline and case history together.
        </Text>
        <ScreenSummary
          items={[
            { label: "Queries in your scope", value: data?.total ?? "—" },
            {
              label: "Awaiting response",
              value: data?.stats?.AWAITING_RESPONSE ?? (data ? 0 : "—"),
              accent: "#FBBF24",
            },
            {
              label: "Under review",
              value: data?.stats?.UNDER_REVIEW ?? (data ? 0 : "—"),
            },
            {
              label: "Resolved / closed",
              value: data
                ? (data.stats.RESOLVED || 0) + (data.stats.CLOSED || 0)
                : "—",
              accent: "#34D399",
            },
          ]}
        />
        {!!error && (
          <View style={card}>
            <Text accessibilityRole="alert" style={{ color: "#FDA4AF" }}>
              {error}
            </Text>
            {button("Retry", load, true)}
          </View>
        )}
        {loading && !data && <ActivityIndicator color="#A5B4FC" />}
        {options?.canIssue &&
          !form &&
          !detail &&
          button("New officer query", () =>
            setForm({
              submissionId:
                "query-" +
                Date.now().toString(36) +
                "-" +
                Math.random().toString(36).slice(2) +
                "-" +
                Math.random().toString(36).slice(2),
              employeeId: "",
              locationId: "",
              title: "",
              description: "",
              category: "Post orders",
              priority: "MEDIUM",
              dueAt: new Date(Date.now() + 48 * 3600000).toISOString(),
            }),
          )}
        {!!form && (
          <View style={card}>
            <Text style={{ color: ink, fontSize: 21, fontWeight: "800" }}>
              Prepare query
            </Text>
            <Text style={{ color: muted, fontSize: 12 }}>Officer</Text>
            {choose(
              "employeeId",
              person(
                options?.employees.find((e: any) => e.id === form.employeeId),
              ) || "Select officer",
              (options?.employees || []).map((e: any) => ({
                value: e.id,
                label: person(e),
              })),
            )}
            <Text style={{ color: muted, fontSize: 12 }}>
              Location (optional)
            </Text>
            {choose(
              "locationId",
              options?.locations.find((s: any) => s.id === form.locationId)
                ?.name || "Select location",
              [
                { value: "", label: "No specific location" },
                ...(options?.locations || []).map((s: any) => ({
                  value: s.id,
                  label: s.name,
                })),
              ],
            )}
            <Text style={{ color: muted, fontSize: 12 }}>Category</Text>
            {choose(
              "category",
              form.category,
              [
                "Attendance / punctuality",
                "Appearance / uniform",
                "Post orders",
                "Conduct",
                "Work performance",
                "Other",
              ].map((v) => ({ value: v, label: v })),
            )}
            <Text style={{ color: muted, fontSize: 12 }}>Priority</Text>
            {choose(
              "priority",
              form.priority,
              ["LOW", "MEDIUM", "HIGH", "URGENT"].map((v) => ({
                value: v,
                label: v,
              })),
            )}
            <Text style={{ color: muted, fontSize: 12 }}>Title</Text>
            <TextInput
              accessibilityLabel="Query title"
              value={form.title}
              maxLength={200}
              onChangeText={(title) => setForm({ ...form, title })}
              placeholder="Brief, factual subject"
              placeholderTextColor={muted}
              style={field}
            />
            <Text style={{ color: muted, fontSize: 12 }}>
              Facts and response requested
            </Text>
            <TextInput
              accessibilityLabel="Query details"
              multiline
              value={form.description}
              maxLength={20000}
              onChangeText={(description) => setForm({ ...form, description })}
              placeholder="Describe the event, date, relevant post instruction and the explanation requested. Avoid assumptions about guilt."
              placeholderTextColor={muted}
              style={[field, { minHeight: 170, textAlignVertical: "top" }]}
            />
            <Text style={{ color: muted, fontSize: 12 }}>
              Response deadline (site time)
            </Text>
            <Text style={{ color: ink }}>{stamp(form.dueAt)}</Text>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              {[24, 48, 72, 168].map((hours) =>
                button(
                  hours === 168 ? "7 days" : hours + " hours",
                  () =>
                    setForm({
                      ...form,
                      dueAt: new Date(
                        Date.now() + hours * 3600000,
                      ).toISOString(),
                    }),
                  true,
                ),
              )}
            </View>
            <Text style={{ color: muted, fontSize: 12, lineHeight: 20 }}>
              The officer receives this query and may respond or acknowledge
              receipt. Issuing a query is not a finding of misconduct. Final
              decisions remain in the existing administrative process.
            </Text>
            {button(busy ? "Issuing…" : "Review & issue", () =>
              Alert.alert(
                "Issue query to " +
                  person(
                    options?.employees.find(
                      (e: any) => e.id === form.employeeId,
                    ),
                  ) +
                  "?",
                "The officer will see the facts and response deadline.",
                [
                  { text: "Cancel", style: "cancel" },
                  { text: "Issue query", onPress: () => void issue() },
                ],
              ),
            )}
            {button("Cancel", () => setForm(null), true)}
          </View>
        )}
        {!!detail && (
          <View style={card}>
            <Text style={{ color: "#A5B4FC", fontSize: 12 }}>
              {detail.reference} · {detail.status.replace(/_/g, " ")}
            </Text>
            <Text style={{ color: ink, fontSize: 21, fontWeight: "800" }}>
              {detail.title}
            </Text>
            <Text style={{ color: muted }}>
              {person(detail.employee)} ·{" "}
              {detail.locationName || "No specific site"}
            </Text>
            <Text style={{ color: muted }}>
              Response by {stamp(detail.dueAt)}
            </Text>
            <Text selectable style={{ color: ink, lineHeight: 24 }}>
              {detail.description}
            </Text>
            {detail.status === "DRAFT" &&
              button("Issue saved draft", () => void issue(detail))}
            {!!detail.resolution && (
              <View
                style={{
                  backgroundColor: "#12372F",
                  padding: 16,
                  borderRadius: 12,
                  gap: 8,
                }}
              >
                <Text style={{ color: "#A7F3D0", fontWeight: "800" }}>
                  Company decision
                </Text>
                <Text style={{ color: ink, lineHeight: 23 }}>
                  {detail.resolution}
                </Text>
              </View>
            )}
            <Text style={{ color: ink, fontWeight: "800" }}>
              Shared case history
            </Text>
            {detail.events?.map((event: any) => (
              <View
                key={event.id}
                style={{
                  borderLeftWidth: 2,
                  borderColor: "#6366F1",
                  paddingLeft: 12,
                  gap: 6,
                }}
              >
                <Text style={{ color: muted, fontSize: 12 }}>
                  {stamp(event.createdAt)} · {event.actorName}
                </Text>
                <Text style={{ color: ink, lineHeight: 22 }}>
                  {event.message}
                </Text>
              </View>
            ))}
          </View>
        )}
        {!form && !detail && (
          <>
            <Text style={{ color: ink, fontSize: 19, fontWeight: "800" }}>
              Recent queries
            </Text>
            {!loading && data && !data.rows.length && (
              <Text style={{ color: muted }}>
                No queries in your management scope yet.
              </Text>
            )}
            {data?.rows.map((record: any) => (
              <TouchableOpacity
                key={record.id}
                accessibilityRole="button"
                disabled={busy}
                onPress={() => open(record)}
                style={card}
              >
                <Text style={{ color: "#A5B4FC", fontSize: 12 }}>
                  {record.reference} · {record.status.replace(/_/g, " ")}
                </Text>
                <Text style={{ color: ink, fontSize: 18, fontWeight: "700" }}>
                  {record.title}
                </Text>
                <Text style={{ color: muted }}>{person(record.employee)}</Text>
                <Text style={{ color: muted, fontSize: 12 }}>
                  Response by {stamp(record.dueAt)}
                </Text>
              </TouchableOpacity>
            ))}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              {button(
                "Previous",
                () => setPage((p) => p - 1),
                true,
                page === 1,
              )}
              <Text style={{ color: muted, fontSize: 12 }}>Page {page}</Text>
              {button(
                "Next",
                () => setPage((p) => p + 1),
                true,
                !data || page * 10 >= data.total,
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
