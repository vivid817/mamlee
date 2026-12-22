import React, { useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Text, View } from "react-native";
import { api } from "../src/api/client";
import { useAuth } from "../src/auth/AuthContext";
import { Button, Field } from "../src/components/ui";
import { colors } from "../src/theme";

export default function Login() {
  const { signIn } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!email.trim() || !password) return Alert.alert("Enter your email and password");
    if (mode === "register" && !name.trim()) return Alert.alert("Enter a display name");
    if (mode === "register" && password.length < 8) return Alert.alert("Password must be at least 8 characters");
    setBusy(true);
    try {
      const res = mode === "login"
        ? await api.login(email.trim(), password)
        : await api.register(email.trim(), password, name.trim());
      await signIn(res);
    } catch (e: any) {
      Alert.alert(mode === "login" ? "Sign in failed" : "Sign up failed", e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, justifyContent: "center", padding: 24, backgroundColor: colors.bg }}>
      <Text style={{ fontSize: 30, fontWeight: "800", color: colors.text, marginBottom: 4 }}>Recipe Book</Text>
      <Text style={{ color: colors.muted, marginBottom: 24 }}>Snap a dish. Get the recipe.</Text>
      {mode === "register" && <Field label="Display name" value={name} onChangeText={setName} />}
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === "login" ? "current-password" : "new-password"} />
      <Button title={mode === "login" ? "Sign in" : "Create account"} onPress={submit} loading={busy} />
      <View style={{ height: 12 }} />
      <Button variant="secondary" title={mode === "login" ? "New here? Create an account" : "Have an account? Sign in"}
        onPress={() => setMode(mode === "login" ? "register" : "login")} />
    </KeyboardAvoidingView>
  );
}
