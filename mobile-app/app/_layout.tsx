import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { DrawProvider } from '../services/DrawContext';
import { ThemeProvider, useTheme } from '../theme/ThemeContext';

function RootNavigator() {
  const { resolvedScheme, colors } = useTheme();

  return (
    <>
      <StatusBar style={resolvedScheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <DrawProvider>
          <RootNavigator />
        </DrawProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
