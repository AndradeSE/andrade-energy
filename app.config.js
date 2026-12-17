const gerador =
  process.env.EXPO_PUBLIC_APP_VARIANT === "gerador";
const preview = process.env.EXPO_PUBLIC_APP_ENV === "preview";
const atendimentoPreview = gerador && preview && process.env.ANDRADE_PREVIEW_ATENDIMENTO === "1";
const emulatorBuild = preview && process.env.ANDRADE_ANDROID_EMULATOR === "1";
const universalBuild = process.env.ANDRADE_ANDROID_UNIVERSAL === "1";
const generatorShareBuild = gerador && !preview && process.env.ANDRADE_GENERATOR_SHARE_BUILD === "1";
const atendimentoProducao = generatorShareBuild && process.env.ANDRADE_ATENDIMENTO_PRODUCAO === "1";
const consumerCameraBuild = !gerador && !preview && process.env.ANDRADE_CONSUMER_CAMERA_BUILD === "1";
const nativeRefreshFixed = process.env.ANDRADE_NATIVE_REFRESH_FIXED === "1";
const compatibility32 = process.env.ANDRADE_ANDROID_32BIT === "1" || universalBuild;
const nativeCemigBrowser = gerador && process.env.ANDRADE_NATIVE_CEMIG_BROWSER === "1";
const nativeCemigAutomation = nativeCemigBrowser && (preview ? process.env.ANDRADE_CEMIG_AUTOMATION_PREVIEW === "1" : process.env.ANDRADE_CEMIG_AUTOMATION_PRODUCTION === "1");
// Production IA requires a new native APK; older production runtimes stay isolated.
const assistantNative = preview || process.env.EXPO_PUBLIC_ENABLE_GEMINI_LIVE === "1";
const variant = gerador ? "gerador" : "consumidor";
const packageId = `com.andradese.energy.${variant}${preview ? ".preview" : ""}`;
const scheme = `andradeenergy${variant}${preview ? "preview" : ""}`;
const icon = preview ? `./assets/images/android-icon-${variant}-preview.png` : `./assets/images/android-brand-${variant}.png`;

const consumerProjectId =
  "45f35f6f-4f6a-4452-b2e4-02932e778b2b";

const generatorProjectId =
  "fb9568d6-9bf0-4c1c-b30f-6ea034b90655";

const easProjectId =
  gerador
    ? generatorProjectId
    : consumerProjectId;

module.exports = {
  expo: {
    name: `Andrade Energy ${gerador ? "Gerador" : "Consumidor"}${preview ? " Preview" : ""}`,

    slug: gerador
      ? "andrade-energy-gerador"
      : "andrade-energy",

    version: "1.0.0",

    orientation: "portrait",

    icon,

    scheme,

    // As telas do aplicativo (inclusive o carregamento inicial) usam a paleta clara.
    // Evita que o Android aplique o tema escuro apenas à janela nativa de abertura.
    userInterfaceStyle: "light",

    android: {
      userInterfaceStyle: "light",
      backgroundColor: "#DFE8E3",
      googleServicesFile: preview ? "./firebase/google-services-preview.json" : "./firebase/google-services.json",
      // Mantém o filtro de intent específico de cada APK. Sem isso, um
      // prebuild reutilizado pode acumular os dois schemes e o Android passa
      // a oferecer também o app Gerador ao abrir um convite de consumidor.
      scheme,

      package: packageId,

      versionCode: atendimentoProducao ? 72 : atendimentoPreview ? 68 : gerador && preview ? 9 : generatorShareBuild && process.env.ANDRADE_PDF_PRINT_BUILD === "1" ? (process.env.ANDRADE_CEMIG_LOGIN_BUILD === "1" ? 19 : 16) : generatorShareBuild ? 14 : consumerCameraBuild ? 13 : gerador ? (preview ? 4 : 12) : nativeRefreshFixed ? (preview ? 3 : 10) : preview ? 2 : universalBuild ? 9 : gerador ? (nativeCemigAutomation ? 8 : nativeCemigBrowser ? 7 : 5) : 8,
      permissions: ["android.permission.REQUEST_INSTALL_PACKAGES", "android.permission.POST_NOTIFICATIONS", ...(assistantNative ? ["android.permission.RECORD_AUDIO"] : [])],

      predictiveBackGestureEnabled: false,

      softwareKeyboardLayoutMode: "resize",

      adaptiveIcon: {
        backgroundColor: preview ? (gerador ? "#FFFFFF" : "#020617") : "#EEF5F1",
        foregroundImage: variant === "gerador" ? icon.replace(".png", "-adaptive.png") : icon,
      },
    },

    androidNavigationBar: {
      backgroundColor: "#F5F6F5",
      barStyle: "dark-content",
    },

    ios: {
      supportsTablet: true,

      bundleIdentifier: packageId,
      ...(assistantNative ? { infoPlist: { NSMicrophoneUsageDescription: "A conversa de voz pode enviar áudio ao Gemini Live após sua autorização." } } : {}),
    },

    web: {
      output: "static",

      favicon:
        "./assets/images/favicon.png",
    },

    plugins: [
      ...(gerador ? ["./plugins/with-share-inbox"] : []),
      ["expo-camera", { cameraPermission: "Permita fotografar o medidor no aplicativo.", microphonePermission: false, recordAudioAndroid: false }],
      ...(nativeRefreshFixed ? ["./plugins/with-refresh-transition-fix"] : []),
      "expo-router",
      ...(assistantNative ? [["expo-audio", { microphonePermission: "A conversa de voz pode enviar áudio ao Gemini Live após sua autorização." }]] : []),
      ...(assistantNative ? [["react-native-audio-api", { iosBackgroundMode: false, androidForegroundService: false, androidPermissions: [], disableFFmpeg: true }]] : []),

      [
        "expo-splash-screen",
        {
          // A logo nativa usa a mesma arte da abertura animada do app.
          // Esta alteração exige um novo APK.
          image: "./assets/images/andrade-portal-logo-startup.png",
          imageWidth: 200,
          resizeMode: "contain",
          backgroundColor: preview ? "#DFE8E3" : "#EAF5EF",
        },
      ],

      "expo-secure-store",

      "expo-local-authentication",

      [
        "expo-notifications",
        {
          color: "#079454",
          defaultChannel: "carteira",
        },
      ],

      [
        "expo-web-browser",
        {
          experimentalLauncherActivity: true,
        },
      ],

      // Precisa vir depois do expo-web-browser: corrige a atividade que ele gera.
      "./plugins/with-notification-launcher-extras",

      [
        "expo-build-properties",
        {
          android: {
            usesCleartextTraffic: false,
            ...(compatibility32 ? { buildArchs: universalBuild ? ["armeabi-v7a", "arm64-v8a"] : ["armeabi-v7a"] } : preview ? { buildArchs: [emulatorBuild ? "x86_64" : "arm64-v8a"] } : {}),
          },
        },
      ],
      ...(assistantNative ? [...(!compatibility32 ? [["llama.rn", { enableEntitlements: true, entitlementsProfile: "production", forceCxx20: true, enableOpenCL: false }]] : []), "expo-speech-recognition"] : []),
      "./plugins/with-variant-scheme",
      "./plugins/with-cemig-browser",
    ],

    experiments: {
      typedRoutes: true,
      reactCompiler: true,
    },

    extra: {
      localModelDisabled: compatibility32,
      nativeCemigBrowser,
      nativeCemigAutoleitura: nativeCemigBrowser,
      nativeCemigAutomation,
      appEnvironment: preview ? "preview" : "production",
      appVariant: gerador
        ? "gerador"
        : "consumidor",

      router: {},

      eas: {
        projectId: easProjectId,
      },
    },

    runtimeVersion: atendimentoProducao ? "1.0.72-production-gerador-atendimento" : atendimentoPreview ? "1.0.68-preview-gerador-atendimento" : !gerador && preview && process.env.ANDRADE_CONSUMER_PREVIEW_PDF === "1" ? "1.0.12-preview-consumidor-pdf" : gerador && preview ? "1.0.16-preview-gerador-pdf-print" : generatorShareBuild && process.env.ANDRADE_PDF_PRINT_BUILD === "1" ? "1.0.16-production-gerador-pdf-print" : generatorShareBuild ? "1.0.15-production-gerador-share" : consumerCameraBuild ? "1.0.14-production-consumidor-camera" : gerador && !preview && nativeCemigBrowser ? "1.0.13-production-autoleitura" : gerador && process.env.ANDRADE_OTA_LEGACY_GENERATOR !== "1" ? `1.0.12-${preview ? "preview" : "production"}-pdf-voice` : nativeRefreshFixed ? `1.0.11-${preview ? "preview" : "production"}-refresh-fixed` : compatibility32 ? (preview ? "1.0.10-preview-arm32" : "1.0.10-production-arm32") : nativeCemigAutomation ? (preview ? "1.0.9-preview-cemig-worker" : "1.0.9-production-cemig-worker") : nativeCemigBrowser ? (preview ? "1.0.8-preview-cemig-vault" : "1.0.8-production-cemig-vault") : preview ? "1.0.4-preview-live-awake" : assistantNative ? "1.0.4-production-live-awake" : {
      policy: "appVersion",
    },

    updates: {
      url: `https://u.expo.dev/${easProjectId}`,
      requestHeaders: { "expo-channel-name": `${preview ? "preview" : "production"}-${variant}` },
    },
  },
};
