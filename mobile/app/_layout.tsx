import "../global.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";
import { AuthProvider, useAuth } from "../src/auth/AuthContext";
import { colors } from "../src/theme";

// Keep the native splash screen up while we check for a stored session (AuthContext's
// "loading" phase), so the app goes straight from splash to login/home with no
// loading spinner flash in between. Called at module scope per expo-splash-screen's docs.
void SplashScreen.preventAutoHideAsync();

function Routes() {
  const { status } = useAuth();
  useEffect(() => {
    if (status !== "loading") void SplashScreen.hideAsync();
  }, [status]);
  if (status === "loading") return null;
  const signedIn = status === "signedIn";
  return (
    <Stack screenOptions={{ headerTintColor: colors.text, headerStyle: { backgroundColor: colors.bg }, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "iSear" }} />
        <Stack.Screen name="draft" options={{ title: "New recipe", presentation: "modal" }} />
        <Stack.Screen name="recipe/[id]" options={{ title: "" }} />
        <Stack.Screen name="recipe/edit/[id]" options={{ title: "Edit recipe" }} />
        <Stack.Screen name="recipe/optimize/[id]" options={{ title: "Optimize" }} />
        <Stack.Screen name="recipe/plans/[id]" options={{ title: "Add to plan", presentation: "modal" }} />
        <Stack.Screen name="plan/new" options={{ title: "New plan" }} />
        <Stack.Screen name="plan/[id]" options={{ title: "" }} />
        <Stack.Screen name="plan/edit/[id]" options={{ title: "Edit plan" }} />
        <Stack.Screen name="plan/add/[id]" options={{ title: "Add recipes" }} />
        <Stack.Screen name="plan/ingredients/[id]" options={{ title: "Ingredients" }} />
        <Stack.Screen name="plan/shopping/[id]" options={{ title: "Shopping list" }} />
        <Stack.Screen name="user/[id]" options={{ title: "" }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 15_000 } } }));
  return (
    <QueryClientProvider client={client}>
      <AuthProvider>
        <StatusBar style="dark" />
        <Routes />
      </AuthProvider>
    </QueryClientProvider>
  );
}
