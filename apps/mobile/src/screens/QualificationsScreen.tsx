import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Image,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as DocumentPicker from "expo-document-picker";
import api from "../services/api";
import { getAccessToken } from "../services/sessionStore";
import { shareMobileFile } from "../services/mobileFiles";
import ScreenSummary from "../components/ScreenSummary";
import {
  credentialDate,
  credentialISO,
  credentialFromRecord,
} from "../services/credentialDates";
const issuers = ["DLCP", "Maryland State Police Licensing Division"];
const empty = () => ({
  name: "",
  type: "LICENSE",
  issuingOrganization: "",
  credentialId: "",
  issueDate: null as Date | null,
  expiryDate: null as Date | null,
  fileUrl: null as string | null,
});
export default function QualificationsScreen({ navigation, route }: any) {
  const [rows, setRows] = useState<any[]>([]),
    [departments, setDepartments] = useState<string[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [form, setForm] = useState<any>(route.params?.add ? empty() : null),
    [detail, setDetail] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [query, setQuery] = useState(""),
    [dropdown, setDropdown] = useState(""),
    [dateField, setDateField] = useState<"issueDate" | "expiryDate" | null>(
      null,
    ),
    [draftDate, setDraftDate] = useState(new Date()),
    [token, setToken] = useState<string | null>(null);
  const generation = useRef(0),
    lock = useRef(false);
  const load = useCallback(async () => {
    const version = ++generation.current;
    setLoading(true);
    setError("");
    try {
      const [list, options] = await Promise.all([
        api.get("/employees/me/qualifications"),
        api.get("/employees/qualifications/options"),
      ]);
      const currentToken = await getAccessToken();
      if (version !== generation.current) return;
      setRows(
        (list.data || []).filter((r: any) =>
          ["CERTIFICATION", "LICENSE"].includes(r.type),
        ),
      );
      setDepartments((options.data.departments || []).map((d: any) => d.name));
      setToken(currentToken);
    } catch (e: any) {
      if (version === generation.current)
        setError(
          e.response?.data?.message || "Unable to load licenses. Please retry.",
        );
    } finally {
      if (version === generation.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    setForm(route.params?.add ? empty() : null);
    setDetail(null);
    setDateField(null);
    setDropdown("");
  }, [route.params?.add, route.params?.openKey]);
  useFocusEffect(
    useCallback(() => {
      if (!form && !detail) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (dateField) setDateField(null);
        else if (dropdown) setDropdown("");
        else {
          setForm(null);
          setDetail(null);
        }
        return true;
      });
      return () => sub.remove();
    }, [form, detail, dateField, dropdown]),
  );
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        generation.current++;
      };
    }, [load]),
  );
  const edit = (row: any) => {
    setDetail(null);
    setForm({
      ...row,
      issueDate: credentialFromRecord(row.issueDate),
      expiryDate: credentialFromRecord(row.expiryDate),
    });
    setDropdown("");
    setDateField(null);
  };
  const upload = async () => {
    if (lock.current) return;
    const result = await DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "image/*"],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const file = result.assets[0];
    if ((file.size || 0) > 25 * 1024 * 1024)
      return Alert.alert("File too large", "Choose a file smaller than 25 MB.");
    lock.current = true;
    setBusy(true);
    try {
      const body = new FormData();
      body.append("file", {
        uri: file.uri,
        name: file.name,
        type: file.mimeType || "application/octet-stream",
      } as any);
      const response = await api.post("/uploads", body, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (!response.data.url) throw Error("Upload failed");
      setForm((f: any) => ({ ...f, fileUrl: response.data.url }));
    } catch (e: any) {
      Alert.alert(
        "Upload",
        e.response?.data?.message || e.message || "Unable to upload file.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const save = async () => {
    if (lock.current || !form) return;
    if (!form.name.trim())
      return Alert.alert(
        "Name required",
        "Select the license department or enter the certification name.",
      );
    if (form.issueDate && form.expiryDate && form.expiryDate < form.issueDate)
      return Alert.alert(
        "Check dates",
        "Expiry date cannot be before issue date.",
      );
    lock.current = true;
    setBusy(true);
    try {
      const payload = {
        name: form.name.trim(),
        type: form.type,
        issuingOrganization: form.issuingOrganization || null,
        credentialId: form.credentialId.trim() || null,
        issueDate: credentialISO(form.issueDate),
        expiryDate: credentialISO(form.expiryDate),
        fileUrl: form.fileUrl || null,
      };
      if (form.id)
        await api.patch("/employees/me/qualifications/" + form.id, payload);
      else await api.post("/employees/me/qualifications", payload);
      setForm(null);
      setDateField(null);
      setDropdown("");
      await load();
      Alert.alert("Saved", "Your license record has been updated.");
    } catch (e: any) {
      Alert.alert(
        "Unable to save",
        e.response?.data?.message ||
          "Please retry. Your entries have been kept.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const openDocument = async (row: any) => {
    if (!row.fileUrl || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const extension = String(row.fileUrl)
        .split("?")[0]
        .split(".")
        .pop()
        ?.toLowerCase();
      await shareMobileFile(
        row.fileUrl,
        "license-" + (row.id || "document") + "." + extension,
        extension === "pdf",
      );
    } catch (e: any) {
      Alert.alert("Document", e.message || "Unable to open this file.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const button = (label: string, action: () => void, secondary = false) => (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={busy}
      onPress={action}
      style={[
        styles.button,
        secondary && styles.secondary,
        busy && { opacity: 0.5 },
      ]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </TouchableOpacity>
  );
  const select = (key: string, label: string, options: string[]) => (
    <View style={{ gap: 8 }}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityState={{ expanded: dropdown === key }}
        disabled={busy}
        onPress={() => {
          setDropdown(dropdown === key ? "" : key);
          setDateField(null);
        }}
        style={styles.field}
      >
        <Text style={[styles.body, { flex: 1 }]}>
          {form[key] || "Select " + label.toLowerCase()}
        </Text>
        <Ionicons name="chevron-down" color="#A5B4FC" size={18} />
      </TouchableOpacity>
      {dropdown === key && (
        <View style={styles.options}>
          {[
            ...new Set([
              ...(form[key] && !options.includes(form[key]) ? [form[key]] : []),
              ...options,
            ]),
          ].map((value) => (
            <TouchableOpacity
              key={value}
              accessibilityRole="button"
              onPress={() => {
                setForm({ ...form, [key]: value });
                setDropdown("");
              }}
              style={styles.option}
            >
              <Text style={styles.body}>{value}</Text>
              {form[key] === value && (
                <Ionicons name="checkmark" size={18} color="#34D399" />
              )}
            </TouchableOpacity>
          ))}
          {!options.length && (
            <Text style={styles.muted}>
              No active departments available. Pull down to retry or contact
              your administrator.
            </Text>
          )}
        </View>
      )}
    </View>
  );
  const visible = rows.filter((r) =>
    [r.name, r.issuingOrganization, r.credentialId]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const expiring = rows.filter(
    (r) =>
      r.expiryDate &&
      +new Date(r.expiryDate) >= Date.now() &&
      +new Date(r.expiryDate) - Date.now() <= 90 * 86400000,
  ).length;
  const expired = rows.filter(
    (r) => r.expiryDate && +new Date(r.expiryDate) < Date.now(),
  ).length;
  let previewURI = "",
    imageHeaders: any;
  if (detail?.fileUrl) {
    try {
      const base = String(api.defaults.baseURL);
      const u = new URL(detail.fileUrl, new URL(base).origin);
      if (
        u.origin === new URL(base).origin &&
        /\/(?:api\/)?uploads\//.test(u.pathname)
      )
        u.searchParams.set("stream", "1");
      previewURI = u.href;
      if (u.origin === new URL(base).origin && token)
        imageHeaders = { Authorization: "Bearer " + token };
    } catch {}
  }
  return (
    <SafeAreaView edges={["top", "left", "right"]} style={styles.page}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={load}
            tintColor="#A5B4FC"
          />
        }
      >
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => {
            if (form || detail) {
              setForm(null);
              setDetail(null);
              setDropdown("");
              setDateField(null);
            } else navigation.goBack();
          }}
        >
          <Text style={styles.back}>
            ‹ {form || detail ? "All licenses" : "Profile"}
          </Text>
        </TouchableOpacity>
        <Text style={styles.title}>
          {form
            ? form.id
              ? "Edit credential"
              : "Add credential"
            : detail
              ? "Credential details"
              : "Certifications & licenses"}
        </Text>
        <Text style={styles.muted}>
          Keep your credentials, renewal dates and supporting documents
          together.
        </Text>
        {!!error && (
          <View style={styles.card}>
            <Text accessibilityRole="alert" style={{ color: "#FDA4AF" }}>
              {error}
            </Text>
            {button("Retry", load, true)}
          </View>
        )}
        {!form && !detail && (
          <>
            <ScreenSummary
              items={[
                { label: "Total credentials", value: rows.length },
                {
                  label: "Renew within 90 days",
                  value: expiring,
                  accent: "#FBBF24",
                },
                { label: "Expired", value: expired, accent: "#FB7185" },
              ]}
            />
            {button("Add license or certification", () => {
              setForm(empty());
              setDropdown("");
            })}
            <TextInput
              accessibilityLabel="Search licenses"
              placeholder="Search name, issuer or credential ID"
              placeholderTextColor="#8190AA"
              value={query}
              onChangeText={setQuery}
              style={styles.field}
            />
            {!loading && !visible.length && !error && (
              <Text style={styles.muted}>
                No matching credentials. Add your license to get started.
              </Text>
            )}
            {visible.map((row) => (
              <View key={row.id} style={styles.card}>
                <Text style={styles.eyebrow}>
                  {row.type} · {row.status}
                </Text>
                <Text style={styles.heading}>{row.name}</Text>
                <Text style={styles.muted}>
                  {row.issuingOrganization || "Issuer not recorded"}
                </Text>
                <Text style={styles.body}>
                  Expires {credentialDate(credentialFromRecord(row.expiryDate))}
                </Text>
                <View style={styles.row}>
                  {button("View details", () => setDetail(row), true)}
                  {button("Edit", () => edit(row), true)}
                </View>
              </View>
            ))}
          </>
        )}
        {!!detail && (
          <View style={styles.card}>
            <Text style={styles.eyebrow}>
              {detail.type} · {detail.status}
            </Text>
            <Text style={styles.heading}>{detail.name}</Text>
            {[
              ["Issuing organization", detail.issuingOrganization || "Not set"],
              ["Credential ID", detail.credentialId || "Not set"],
              [
                "Issue date",
                credentialDate(credentialFromRecord(detail.issueDate)),
              ],
              [
                "Expiry date",
                credentialDate(credentialFromRecord(detail.expiryDate)),
              ],
            ].map(([label, value]) => (
              <View key={label} style={{ gap: 5 }}>
                <Text style={styles.label}>{label}</Text>
                <Text selectable style={styles.body}>
                  {value}
                </Text>
              </View>
            ))}
            {!!previewURI &&
              /\.(png|jpe?g|webp|heic|heif)(\?|$)/i.test(previewURI) && (
                <Image
                  source={{ uri: previewURI, headers: imageHeaders }}
                  resizeMode="contain"
                  style={{
                    width: "100%",
                    height: 250,
                    borderRadius: 12,
                    backgroundColor: "#080D1B",
                  }}
                />
              )}
            {detail.fileUrl ? (
              button(
                busy ? "Opening…" : "View / share attachment",
                () => void openDocument(detail),
              )
            ) : (
              <Text style={styles.muted}>No attachment uploaded.</Text>
            )}
            {button("Edit credential", () => edit(detail), true)}
          </View>
        )}
        {!!form && (
          <View style={styles.card}>
            {select("type", "Credential type", ["LICENSE", "CERTIFICATION"])}
            {form.type === "LICENSE" ? (
              select("name", "License name / department", departments)
            ) : (
              <>
                <Text style={styles.label}>Certification name</Text>
                <TextInput
                  accessibilityLabel="Certification name"
                  value={form.name}
                  onChangeText={(name) => setForm({ ...form, name })}
                  style={styles.field}
                />
              </>
            )}
            {select("issuingOrganization", "Issuing organization", issuers)}
            <Text style={styles.label}>Credential ID (optional)</Text>
            <TextInput
              accessibilityLabel="Credential ID"
              value={form.credentialId}
              onChangeText={(credentialId) =>
                setForm({ ...form, credentialId })
              }
              style={styles.field}
            />
            {(["issueDate", "expiryDate"] as const).map((key) => (
              <View key={key} style={{ gap: 8 }}>
                <Text style={styles.label}>
                  {key === "issueDate" ? "Issue date" : "Expiry date"} ·
                  MM/DD/YYYY
                </Text>
                <TouchableOpacity
                  disabled={busy}
                  accessibilityRole="button"
                  onPress={() => {
                    setDateField(key);
                    setDraftDate(form[key] || new Date());
                    setDropdown("");
                  }}
                  style={styles.field}
                >
                  <Ionicons name="calendar-outline" size={19} color="#A5B4FC" />
                  <Text style={styles.body}>
                    {form[key] ? credentialDate(form[key]) : "MM/DD/YYYY"}
                  </Text>
                </TouchableOpacity>
                {dateField === key && (
                  <View style={styles.options}>
                    <DateTimePicker
                      value={draftDate}
                      mode="date"
                      locale="en-US"
                      themeVariant="dark"
                      display={Platform.OS === "ios" ? "spinner" : "default"}
                      textColor="#F8FAFC"
                      onChange={(event, date) => {
                        if (Platform.OS === "android") {
                          if (event.type === "set" && date)
                            setForm({ ...form, [key]: date });
                          setDateField(null);
                        } else if (date) setDraftDate(date);
                      }}
                    />
                    {Platform.OS === "ios" && (
                      <View style={styles.row}>
                        {button("Cancel", () => setDateField(null), true)}
                        {button("Use " + credentialDate(draftDate), () => {
                          setForm({ ...form, [key]: draftDate });
                          setDateField(null);
                        })}
                      </View>
                    )}
                  </View>
                )}
                {!!form[key] && (
                  <TouchableOpacity
                    onPress={() => {
                      setForm({ ...form, [key]: null });
                      setDateField(null);
                    }}
                  >
                    <Text style={styles.back}>Clear date</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
            <Text style={styles.label}>Supporting document</Text>
            <Text style={styles.muted}>PDF or image · up to 25 MB</Text>
            {button(
              form.fileUrl ? "Replace uploaded file" : "Upload document",
              () => void upload(),
              true,
            )}
            {!!form.fileUrl && (
              <>
                {button(
                  "View / share current file",
                  () => void openDocument(form),
                  true,
                )}
                <TouchableOpacity
                  disabled={busy}
                  onPress={() => setForm({ ...form, fileUrl: null })}
                >
                  <Text style={{ color: "#FDA4AF" }}>
                    Remove attachment from this record
                  </Text>
                </TouchableOpacity>
              </>
            )}
            {button(busy ? "Saving…" : "Save credential", () => void save())}
            {button(
              "Cancel",
              () => {
                setForm(null);
                setDateField(null);
              },
              true,
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#080D1B" },
  content: { padding: 20, paddingBottom: 32, gap: 18 },
  title: { fontSize: 27, fontWeight: "800", color: "#F1F5F9" },
  heading: { fontSize: 20, fontWeight: "700", color: "#F1F5F9" },
  eyebrow: {
    color: "#A5B4FC",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  label: { color: "#A5B4CB", fontSize: 12, fontWeight: "600" },
  muted: { color: "#94A3B8", fontSize: 13, lineHeight: 21 },
  body: { color: "#E2E8F0", fontSize: 15, lineHeight: 23 },
  back: { color: "#A5B4FC", fontWeight: "600", fontSize: 14 },
  card: {
    padding: 20,
    borderRadius: 20,
    backgroundColor: "#121B2E",
    borderColor: "#29354D",
    borderWidth: 1,
    gap: 16,
  },
  row: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
  field: {
    padding: 14,
    borderRadius: 12,
    borderColor: "#334155",
    borderWidth: 1,
    backgroundColor: "#0C1426",
    color: "#F1F5F9",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  button: {
    backgroundColor: "#4F46E5",
    padding: 14,
    borderRadius: 12,
    alignItems: "center",
  },
  secondary: { backgroundColor: "#26334D" },
  buttonText: { color: "#F1F5F9", fontSize: 13, fontWeight: "700" },
  options: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: "#0C1426",
    borderWidth: 1,
    borderColor: "#334155",
    gap: 10,
  },
  option: {
    padding: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#26334D",
  },
});
