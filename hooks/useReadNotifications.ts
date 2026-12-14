import { useEffect, useState } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createNotificationReadStore } from "../utils/notificationReadStore";
import { notificationReadIdsFromData } from "../utils/notificationPushIds";

const store = createNotificationReadStore(AsyncStorage);

/**
 * Tira da bandeja do Android os avisos que já foram lidos no app, para que
 * o ícone do aplicativo não continue indicando aviso pendente.
 */
async function limparBandeja(lidas: string[]) {
  if (Platform.OS === "web" || !lidas.length) return;
  try {
    const Notifications = await import("expo-notifications");
    const alvo = new Set(lidas);
    const apresentadas = await Notifications.getPresentedNotificationsAsync();
    await Promise.all(apresentadas
      .filter((item) => notificationReadIdsFromData(item.request.content.data).some((id) => alvo.has(id)))
      .map((item) => Notifications.dismissNotificationAsync(item.request.identifier)));
  } catch {
    // A bandeja é só um reflexo; a leitura já ficou salva.
  }
}

async function marcar(userId: string, ids: string[]) {
  await store.markMany(userId, ids);
  void limparBandeja(ids);
}

/** Marca como lido o aviso aberto pela bandeja do Android. */
export function markNotificationReadFromPush(userId: string | undefined, data: unknown) {
  const ids = notificationReadIdsFromData(data);
  if (!userId || !ids.length) return Promise.resolve();
  return store.markMany(userId, ids);
}

export function useReadNotifications(userId?: string) {
  const [snapshot, setSnapshot] = useState<{ userId: string; ids: string[] } | null>(null);
  useEffect(() => {
    if (!userId) return;
    const unsubscribe = store.subscribe(userId, (ids) => setSnapshot({ userId, ids }));
    void store.load(userId).catch(() => undefined);
    return unsubscribe;
  }, [userId]);
  return {
    ready: Boolean(userId && snapshot?.userId === userId),
    ids: snapshot?.userId === userId ? snapshot?.ids ?? [] : [],
    mark: (id: string) => userId ? marcar(userId, [id]) : Promise.reject(new Error("Sessão indisponível")),
    markMany: (ids: string[]) => userId ? marcar(userId, ids) : Promise.reject(new Error("Sessão indisponível")),
  };
}
