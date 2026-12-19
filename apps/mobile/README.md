# Suma Kaugsai — App Móvil (Android e iOS)

Aplicación móvil híbrida nativa construida con **React Native + Expo** que embebe la plataforma web de **Suma Kaugsai — *"Vivir Bonito"*** con:

- Ícono oficial y pantalla de bienvenida (Splash Screen) con el emblema de Suma Kaugsai.
- Navegación nativa con soporte de botón físico **Atrás** en Android, gestos en iOS y *pull-to-refresh*.
- Apertura automática de enlaces externos (`WhatsApp`, llamadas `tel:`, correos `mailto:`, mapas y redes sociales) en las apps nativas del dispositivo.
- Pantalla nativa de recuperación cuando no hay internet.
- Sesiones/cookies persistentes y soporte para subir comprobantes de pago y fotografías desde el teléfono.

---

## 1. Configuración de URL

Por defecto apunta a tu servidor oficial en HTTPS: `https://sumakaugsai.nexuscloud.com.co` (v1.0.1).  
Si necesitas probar contra otro entorno (staging o local), crea `apps/mobile/.env` (copiando `.env.example`) o edita `eas.json` con:

```env
EXPO_PUBLIC_APP_URL=https://sumakaugsai.nexuscloud.com.co
```

---

## 2. Probarla en tu celular en 2 minutos (Expo Go)

1. Instala **Expo Go** en tu celular Android (Play Store) o iPhone (App Store).
2. Desde la raíz del proyecto en tu PC ejecuta:
   ```powershell
   pnpm --filter @suma-kaugsai/mobile start
   ```
3. Escanea el código QR con la cámara (iPhone) o desde **Expo Go** (Android).

---

## 3. Generar el archivo `.apk` instalable para Android (sin Android Studio)

Con **Expo EAS Build** (gratis para cuentas personales de Expo):

```powershell
npm install -g eas-cli
eas login
cd apps/mobile
eas init
pnpm build:android:apk
```

Al terminar (~8 minutos en la nube de Expo), recibirás un enlace directo y un código QR para descargar e instalar el **`.apk`** de **Suma Kaugsai** en cualquier teléfono Android.

### Para subir a Google Play Store / App Store
- **Android (`.aab`):** `pnpm build:android:play` (usa automáticamente `https://sumakaugsai.nexuscloud.com.co`).
- **iOS (`.ipa`):** `pnpm build:ios` (requiere cuenta de Apple Developer).
