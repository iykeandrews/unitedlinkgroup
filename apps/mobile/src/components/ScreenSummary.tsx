import React from "react";
import { Text, View } from "react-native";
export type SummaryItem = {
  label: string;
  value: string | number;
  accent?: string;
};
export default function ScreenSummary({
  items,
  caption,
}: {
  items: SummaryItem[];
  caption?: string;
}) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {items.map((item) => (
          <View
            key={item.label}
            style={{
              flexGrow: 1,
              flexBasis: "45%",
              padding: 16,
              gap: 9,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: "#29354D",
              backgroundColor: "#111B30",
            }}
          >
            <View
              style={{
                width: 22,
                height: 3,
                borderRadius: 2,
                backgroundColor: item.accent || "#A5B4FC",
              }}
            />
            <Text style={{ color: "#A7B4CE", fontSize: 12, lineHeight: 17 }}>
              {item.label}
            </Text>
            <Text style={{ color: "#F1F5F9", fontSize: String(item.value).length > 8 ? 18 : 24, fontWeight: "800" }}>
              {item.value}
            </Text>
          </View>
        ))}
      </View>
      {!!caption && (
        <Text style={{ color: "#8190AA", fontSize: 11, lineHeight: 17 }}>
          {caption}
        </Text>
      )}
    </View>
  );
}
