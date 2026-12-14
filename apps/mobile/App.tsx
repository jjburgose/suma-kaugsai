import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

void SplashScreen.preventAutoHideAsync().catch(() => {
  // Evita error si ya estaba oculto
});

const DEFAULT_APP_URL = 'https://sumakaugsai.nexuscloud.com.co';
const APP_URL = (process.env.EXPO_PUBLIC_APP_URL || DEFAULT_APP_URL).replace(/\/+$/, '');

// Dominios que deben permanecer dentro de la app (plataforma + pasarelas de pago)
const INTERNAL_HOST_SUFFIXES = [
  'sumakaugsai.nexuscloud.com.co',
  '185.240.88.10',
  'localhost',
  '10.0.2.2',
  'wompi.co',
  'mercadopago.com',
  'mercadopago.com.co',
  'checkout.stripe.com',
];

const EXTERNAL_SCHEMES = ['tel:', 'mailto:', 'sms:', 'whatsapp:', 'geo:', 'intent:'];

const COLORS = {
  forest: '#1F3A2E',
  ochre: '#B98B48',
  earth: '#7A4F36',
  cream: '#F8F5EF',
  sand: '#EFE8DB',
  ink: '#242B26',
  muted: '#5A655E',
  white: '#FFFFFF',
};

function isInternalUrl(rawUrl: string): boolean {
  const lower = rawUrl.toLowerCase();
  if (lower.startsWith('about:') || lower.startsWith('blob:') || lower.startsWith('data:')) {
    return true;
  }
  if (EXTERNAL_SCHEMES.some((scheme) => lower.startsWith(scheme))) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    return INTERNAL_HOST_SUFFIXES.some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`),
    );
  } catch {
    return false;
  }
}

function SumaKaugsaiMobileApp() {
  const webViewRef = useRef<WebView | null>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [progress, setProgress] = useState(0);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);

  const source = useMemo(() => ({ uri: APP_URL }), []);

  // Botón físico Atrás en Android navega dentro del historial de la web
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack && webViewRef.current) {
        webViewRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack]);

  const hideSplash = useCallback(() => {
    setInitialLoaded(true);
    void SplashScreen.hideAsync().catch(() => {});
  }, []);

  const handleNavigationChange = useCallback((navState: WebViewNavigation) => {
    setCanGoBack(navState.canGoBack);
  }, []);

  const handleShouldStartLoad = useCallback((request: ShouldStartLoadRequest): boolean => {
    const { url } = request;
    if (!url) return true;
    if (isInternalUrl(url)) {
      return true;
    }
    // Abre WhatsApp, llamadas, correo, mapas y redes sociales en sus apps nativas
    void Linking.openURL(url).catch(() => {});
    return false;
  }, []);

  const handleRetry = useCallback(() => {
    setHasError(false);
    setErrorDetail(null);
    setProgress(0.15);
    webViewRef.current?.reload();
  }, []);

  const handleGoHome = useCallback(() => {
    setHasError(false);
    setErrorDetail(null);
    webViewRef.current?.injectJavaScript(`window.location.href = ${JSON.stringify(APP_URL)}; true;`);
  }, []);

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <StatusBar style="light" backgroundColor={COLORS.forest} />

      {/* Barra de progreso ocre superior durante navegación */}
      {progress > 0 && progress < 1 && !hasError && (
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
      )}

      <View style={styles.webContainer}>
        <WebView
          ref={webViewRef}
          source={source}
          style={styles.webView}
          onNavigationStateChange={handleNavigationChange}
          onShouldStartLoadWithRequest={handleShouldStartLoad}
          onLoadProgress={({ nativeEvent }) => setProgress(nativeEvent.progress)}
          onLoadEnd={hideSplash}
          onError={({ nativeEvent }) => {
            hideSplash();
            setHasError(true);
            setErrorDetail(nativeEvent.description || 'No fue posible conectar con el servidor.');
          }}
          onHttpError={({ nativeEvent }) => {
            if (nativeEvent.statusCode >= 500) {
              hideSplash();
              setHasError(true);
              setErrorDetail(`El servidor respondió con error ${nativeEvent.statusCode}.`);
            }
          }}
          javaScriptEnabled
          domStorageEnabled
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          allowFileAccess
          allowsBackForwardNavigationGestures
          allowsInlineMediaPlayback
          pullToRefreshEnabled
          mixedContentMode="compatibility"
          setSupportMultipleWindows={false}
          startInLoadingState={false}
        />

        {/* Pantalla de carga inicial con el logo oficial */}
        {!initialLoaded && !hasError && (
          <View style={styles.overlay}>
            <View style={styles.logoCard}>
              <Image
                source={require('./assets/splash-icon.png')}
                style={styles.logoImage}
                resizeMode="contain"
              />
            </View>
            <ActivityIndicator size="large" color={COLORS.forest} style={styles.spinner} />
            <Text style={styles.loadingTitle}>Suma Kaugsai</Text>
            <Text style={styles.loadingSub}>VIVIR BONITO</Text>
          </View>
        )}

        {/* Pantalla nativa amigable cuando no hay conexión */}
        {hasError && (
          <View style={styles.overlay}>
            <View style={styles.logoCardSmall}>
              <Image
                source={require('./assets/icon.png')}
                style={styles.logoImageSmall}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.errorTitle}>Sin conexión con Suma Kaugsai</Text>
            <Text style={styles.errorText}>
              Verifica tu conexión a internet e intenta nuevamente.
            </Text>
            {errorDetail ? <Text style={styles.errorMeta}>{errorDetail}</Text> : null}
            <View style={styles.errorActions}>
              <Pressable style={styles.primaryButton} onPress={handleRetry}>
                <Text style={styles.primaryButtonText}>Reintentar</Text>
              </Pressable>
              <Pressable style={styles.secondaryButton} onPress={handleGoHome}>
                <Text style={styles.secondaryButtonText}>Ir al inicio</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SumaKaugsaiMobileApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.forest,
  },
  progressTrack: {
    height: 3,
    width: '100%',
    backgroundColor: COLORS.sand,
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.ochre,
  },
  webContainer: {
    flex: 1,
    backgroundColor: COLORS.cream,
  },
  webView: {
    flex: 1,
    backgroundColor: COLORS.cream,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.cream,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  logoCard: {
    backgroundColor: COLORS.white,
    padding: 18,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(185, 139, 72, 0.35)',
    elevation: 4,
    shadowColor: '#1F3A2E',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  logoImage: {
    width: 190,
    height: 190,
  },
  logoCardSmall: {
    backgroundColor: COLORS.white,
    padding: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(185, 139, 72, 0.45)',
    marginBottom: 18,
  },
  logoImageSmall: {
    width: 96,
    height: 96,
    borderRadius: 48,
  },
  spinner: {
    marginTop: 24,
  },
  loadingTitle: {
    marginTop: 14,
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.forest,
  },
  loadingSub: {
    marginTop: 4,
    fontSize: 11,
    letterSpacing: 3,
    color: COLORS.earth,
    fontWeight: '600',
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.forest,
    textAlign: 'center',
    marginBottom: 8,
  },
  errorText: {
    fontSize: 14,
    color: COLORS.muted,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 8,
  },
  errorMeta: {
    fontSize: 11,
    color: COLORS.earth,
    textAlign: 'center',
    marginBottom: 20,
  },
  errorActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  primaryButton: {
    backgroundColor: COLORS.forest,
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: 10,
  },
  primaryButtonText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '600',
  },
  secondaryButton: {
    backgroundColor: COLORS.sand,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(31, 58, 46, 0.2)',
  },
  secondaryButtonText: {
    color: COLORS.forest,
    fontSize: 14,
    fontWeight: '600',
  },
});
