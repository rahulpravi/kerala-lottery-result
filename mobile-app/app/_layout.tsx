import React, { useEffect, useRef } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { DrawProvider, useDraws } from '../services/DrawContext';
import { ThemeProvider, useTheme } from '../theme/ThemeContext';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { resolvedScheme, colors } = useTheme();
  const { loading } = useDraws();
  const hiddenRef = useRef(false);

  useEffect(() => {
    const hideSplash = () => {
      if (hiddenRef.current) return;
      hiddenRef.current = true;
      SplashScreen.hideAsync().catch(() => {});
    };

    if (!loading) {
      hideSplash();
      return;
    }

    const fallbackTimer = setTimeout(hideSplash, 1500);
    return () => clearTimeout(fallbackTimer);
  }, [loading]);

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
        <Stack.Screen
          name="result/[date]"
          options={{
            headerShown: true,
            title: 'Draw Result',
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
            headerShadowVisible: false,
            headerTitleStyle: {
              fontWeight: '700',
              fontSize: 17,
            },
          }}
        />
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
