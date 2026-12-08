import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { createSecureSession } from "./secure-session";
import { readContingencyControl, resolveContingencyTarget } from "../config/contingency-policy";
import { environmentKeySuffix } from "../config/environment";
import Constants from 'expo-constants';
import * as Application from 'expo-application';
import * as IntentLauncher from 'expo-intent-launcher';
import { sessionUserId } from './session-identity';

export const CHAVE_ESTADO_AUTOLEITURA = `@andrade_autoleitura_estado${environmentKeySuffix}`;
const CHAVE = `@andrade_energy_usuario${environmentKeySuffix}`;
const secureSession = createSecureSession({
  getItem: SecureStore.getItemAsync,
  setItem: (key, value) => SecureStore.setItemAsync(key, value, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }),
  removeItem: SecureStore.deleteItemAsync,
}, AsyncStorage, CHAVE, `andrade.session${environmentKeySuffix}`);

function pacoteAutomacao(){
 const id=Application.applicationId;
 if(id!=='com.andradese.energy.gerador'&&id!=='com.andradese.energy.gerador.preview')throw new Error('Instalação do navegador integrado não reconhecida.');
 return id;
}
async function encerrarAutomacaoNativa(){
  if(Platform.OS!=='android'||Constants.expoConfig?.extra?.nativeCemigAutomation!==true)return;
  const result=await IntentLauncher.startActivityAsync('android.intent.action.VIEW',{
    packageName:pacoteAutomacao(),className:'br.com.andradeenergy.cemig.CemigBrowserActivity',extra:{rateioAutomationClearAll:true},
  });
  if(result.resultCode!==-1)throw new Error('Não foi possível encerrar as tarefas de rateio. Tente sair novamente.');
}

export async function salvarSessao(usuario: any) {
  if (Platform.OS !== "web") {
    const anterior=await secureSession.get();
    const anteriorId = sessionUserId(anterior);
    const novoId = sessionUserId(usuario);
    if(anteriorId && anteriorId !== novoId){
      await encerrarAutomacaoNativa();
      await AsyncStorage.removeItem(CHAVE_ESTADO_AUTOLEITURA).catch(() => undefined);
    }
    else if(anteriorId && anteriorId === novoId && anterior?.token!==usuario?.token&&Platform.OS==='android'&&Constants.expoConfig?.extra?.nativeCemigAutomation===true){
      const ambiente = pacoteAutomacao().endsWith(".preview") ? "preview" : "production";
      const leituraApi = await readContingencyControl(ambiente)
        .then(controle => resolveContingencyTarget(ambiente, controle))
        .catch(() => "");
      await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
        packageName: pacoteAutomacao(),
        className: "br.com.andradeenergy.cemig.CemigBrowserActivity",
        extra: { rateioAutomationRefreshToken: usuario.token, ...(leituraApi ? { leituraAutomationApi: leituraApi } : {}) },
      });
    }
    return secureSession.save(usuario);
  }
  await AsyncStorage.setItem(
    CHAVE,
    JSON.stringify(usuario)
  );
}

export async function obterSessao() {
  if (Platform.OS !== "web") return secureSession.get();
  const dados = await AsyncStorage.getItem(CHAVE);

  if (!dados) {
    return null;
  }

  return JSON.parse(dados);
}

export async function removerSessao() {
  await encerrarAutomacaoNativa();
  await AsyncStorage.removeItem(CHAVE_ESTADO_AUTOLEITURA);
  if (Platform.OS !== "web") return secureSession.remove();
  await AsyncStorage.removeItem(CHAVE);
}

export async function usuarioLogado() {
  const usuario = await obterSessao();

  return !!usuario;
}
