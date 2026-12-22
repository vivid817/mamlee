import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import React, { useState } from "react";
import { Alert, Platform, ScrollView, Text, View } from "react-native";
import { formatPlanDate, fromDateString, toDateString } from "../lib/plans";
import { colors } from "../theme";
import { Button, Chip, Field } from "./ui";

export type PlanFormValues = { name: string; date: string | null; notes: string };

function presets(today = new Date()) {
  const y = today.getFullYear();
  // Next occurrence of a fixed-date holiday (this year, or next year if passed).
  const next = (m: number, d: number) => {
    const t = toDateString(today);
    const s = toDateString(new Date(y, m, d));
    return s >= t ? { year: y, date: s } : { year: y + 1, date: toDateString(new Date(y + 1, m, d)) };
  };
  const xmas = next(11, 25);
  const nye = next(11, 31);
  return [
    { name: `Christmas ${xmas.year}`, date: xmas.date },
    { name: `New Year's Eve ${nye.year}`, date: nye.date },
    { name: "Weekly dinners", date: null },
  ];
}

export function PlanForm({ initial, submitLabel, submitting, onSubmit, showPresets }: {
  initial: PlanFormValues;
  submitLabel: string;
  submitting?: boolean;
  onSubmit: (v: PlanFormValues) => void;
  showPresets?: boolean;
}) {
  const [name, setName] = useState(initial.name);
  const [date, setDate] = useState<string | null>(initial.date);
  const [notes, setNotes] = useState(initial.notes);
  const [picking, setPicking] = useState(false);

  function onPick(e: DateTimePickerEvent, d?: Date) {
    // Android shows a dialog that closes itself; iOS shows an inline calendar.
    if (Platform.OS === "android") setPicking(false);
    if (e.type === "set" && d) setDate(toDateString(d));
  }

  function submit() {
    if (!name.trim()) return Alert.alert("Give the plan a name", 'For example "Christmas 2026".');
    onSubmit({ name: name.trim(), date, notes });
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
      {showPresets && (
        <>
          <Text style={{ color: colors.muted, marginBottom: 8 }}>Quick start</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", marginBottom: 8 }}>
            {presets().map((p) => (
              <Chip key={p.name} label={p.name} selected={name === p.name}
                onPress={() => { setName(p.name); setDate(p.date); }} />
            ))}
          </View>
        </>
      )}
      <Field label="Name" value={name} onChangeText={setName} placeholder="Christmas 2026" maxLength={120} />

      <Text style={{ fontSize: 13, color: colors.muted, marginBottom: 4 }}>Date</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <View style={{ flex: 1 }}>
          <Button variant="secondary" title={date ? formatPlanDate(date) : "Pick a date"} onPress={() => setPicking((v) => !v)} />
        </View>
        {date && <Chip label="Clear" onPress={() => { setDate(null); setPicking(false); }} />}
      </View>
      {picking && (
        <DateTimePicker
          mode="date"
          value={date ? fromDateString(date) : new Date()}
          display={Platform.OS === "ios" ? "inline" : "default"}
          onChange={onPick}
        />
      )}

      <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Guests, timings, dietary needs…" />
      <View style={{ height: 12 }} />
      <Button title={submitLabel} onPress={submit} loading={submitting} />
    </ScrollView>
  );
}
