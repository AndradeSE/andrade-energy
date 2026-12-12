import type { ReactNode } from "react";
import { Alert, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from '../assistant/AssistantNativeControls';
import { Colors } from '../../theme';

type Mode = 'MANUAL' | 'AUTORIZADO' | 'AUTOMATICO';

export default function RateioDeliveryPanel({ manualDisabled, disabled, authorizedBusy, automaticTitle, onChoose, accessControl }: {
  manualDisabled: boolean; disabled: boolean; authorizedBusy: boolean;
  accessControl?: ReactNode; automaticTitle: string; onChoose: (mode: Mode) => void;
}) {
  return <View style={{gap:16}}>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
      <Text accessibilityRole="header" style={{fontSize:20,fontWeight:'700',color:Colors.text}}>Envio à Cemig</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Como funciona o envio à Cemig" style={{padding:12}} onPress={()=>Alert.alert('Envio à Cemig','Manual: gera o CSV para enviar no portal.\n\nAutorizar e enviar: prepara o rateio com os dados disponíveis e pergunta se deseja acompanhar.\n\nAutomático: aguarda os critérios de faturamento e inicia em segundo plano.\n\nConfigure a UC âncora e salve o acesso da Cemig para liberar o envio pelo app.')}>
        <Ionicons name="information-circle-outline" size={24} color={Colors.primary}/>
      </Pressable>
    </View>
    {accessControl}
    {(['MANUAL','AUTORIZADO','AUTOMATICO'] as Mode[]).map(mode => {
      const blocked=mode==='MANUAL'?manualDisabled:disabled||(mode==='AUTORIZADO'&&authorizedBusy);
      const label=mode==='MANUAL'?'Envio manual':mode==='AUTORIZADO'?'Autorizar e enviar':automaticTitle;
      const content=<Text style={{color:blocked?'#50685C':mode==='AUTORIZADO'?'#FFFFFF':Colors.primary,fontWeight:'700',fontSize:17,textAlign:'center'}}>{label}</Text>;
      const style={minHeight:56,padding:16,borderRadius:28,backgroundColor:blocked?'#DFE9E3':mode==='AUTORIZADO'?Colors.primary:Colors.surface,borderWidth:blocked||mode==='AUTORIZADO'?0:1.5,borderColor:Colors.primary,alignItems:'center' as const,justifyContent:'center' as const};
      return blocked?<View key={mode} style={style} accessibilityState={{disabled:true}}>{content}</View>
        :<Pressable key={mode} accessibilityRole="button" accessibilityLabel={label} onPress={()=>onChoose(mode)} style={style}>{content}</Pressable>;
    })}
  </View>;
}
