import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useRef, useState } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";

// Dica de rolagem: na primeira vez, a fileira desliza um pouco sozinha e volta;
// atEnd diz se já chegou ao fim (para esconder o esmaecido da borda).
export function useScrollHint(storageKey: string, enabled: boolean, distance: number) {
  const ref = useRef<any>(null);
  const offset = useRef(0);
  const [atEnd, setAtEnd] = useState(!enabled);
  useEffect(() => { setAtEnd(!enabled); }, [enabled]);
  useEffect(() => {
    if (!enabled || !(distance > 0)) return;
    let ativo = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    AsyncStorage.getItem(storageKey).then(visto => {
      if (!ativo || visto || offset.current > 1) return;
      timers.push(setTimeout(() => ref.current?.scrollTo?.({ x: distance, animated: true }), 1600));
      timers.push(setTimeout(() => { if (offset.current <= distance + 2) ref.current?.scrollTo?.({ x: 0, animated: true }); }, 2500));
      void AsyncStorage.setItem(storageKey, "1");
    }).catch(() => undefined);
    return () => { ativo = false; timers.forEach(clearTimeout); };
  }, [enabled, distance, storageKey]);
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    offset.current = contentOffset.x;
    const fim = contentOffset.x + layoutMeasurement.width >= contentSize.width - 4;
    setAtEnd(prev => (prev === fim ? prev : fim));
  };
  return { ref, onScroll, atEnd };
}
