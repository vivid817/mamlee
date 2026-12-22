import React from "react";
import { View } from "react-native";
import { COURSES, type Course } from "../api/types";
import { Chip } from "./ui";

export function CoursePicker({ value, onChange }: { value: Course; onChange: (c: Course) => void }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
      {COURSES.map((c) => <Chip key={c.key} label={c.label} selected={value === c.key} onPress={() => onChange(c.key)} />)}
    </View>
  );
}
