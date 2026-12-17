import AsyncStorage from "@react-native-async-storage/async-storage";
import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { Alert } from "react-native";
import { night, nightColor, nightStyle } from "./nightPalette";

const key = "andrade.appearance.v1";
const identity = (value: unknown) => value;
const daytime = { gradient: identity, bar: identity, back: identity, style: identity, text: identity, ink: identity, placeholder: identity };
const defaultText = { color: night.text };
const nighttime = {
  style: nightStyle,
  back: (value: unknown) => nightColor(value,"background"),
  bar: () => "light-content",
  gradient: (value: unknown) => Array.isArray(value) ? value.map(stop => nightColor(stop,"background")) : value,
  text: (value: unknown) => value ? [defaultText, nightStyle(value)] : defaultText,
  ink: (value: unknown) => nightColor(value),
  placeholder: () => night.muted,
};
const navigationDark = { ...DarkTheme, colors: {...DarkTheme.colors, background:night.background,
  card:night.surface, text:night.text, border:night.border, primary:night.green, notification:night.danger} };
const AppearanceContext = createContext({ ...daytime, dark: false, setDark: (_value:boolean) => {} });
export const useMobileTheme = () => useContext(AppearanceContext);

export function MobileThemeProvider({children}: PropsWithChildren) {
  const [dark, update] = useState(false);
  const touched = useRef(false);
  const writes = useRef(Promise.resolve());
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(key).then(saved => {
      if (active && !touched.current) update(saved === "dark");
    }).catch(() => {});
    return () => {active = false};
  }, []);
  const setDark = useCallback((enabled:boolean) => {
    touched.current = true;
    update(enabled);
    writes.current = writes.current.then(() => AsyncStorage.setItem(key,enabled ? "dark" : "light"))
      .catch(() => Alert.alert("Aparência","Não foi possível salvar o tema neste aparelho."));
  }, []);
  const value = useMemo(() => ({...(dark ? nighttime : daytime), dark, setDark}), [dark,setDark]);
  return <AppearanceContext.Provider value={value}>
    <ThemeProvider value={dark ? navigationDark : DefaultTheme}>{children}</ThemeProvider>
  </AppearanceContext.Provider>;
}
