import { startActivityAsync } from "expo-intent-launcher";

const busyMessage = "Já há uma tela da Cemig aberta. Feche essa tela e tente novamente.";
let activityInProgress = false;

export async function startReadingActivity(params: Parameters<typeof startActivityAsync>[1]) {
  if (activityInProgress) throw new Error(busyMessage);
  activityInProgress = true;
  try {
    return await startActivityAsync("android.intent.action.VIEW", params);
  } catch (error) {
    if (error instanceof Error && /activity is already started/i.test(error.message)) {
      throw new Error(busyMessage);
    }
    throw error;
  } finally {
    activityInProgress = false;
  }
}
