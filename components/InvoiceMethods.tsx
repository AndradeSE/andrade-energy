import { useMemo, useState } from "react";
import { View, Text } from "react-native";
import { TouchableOpacity } from "./assistant/AssistantNativeControls";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Path, Rect } from "react-native-svg";
import qrcode from "qrcode-generator";
import { Colors } from "../theme";
import { Button } from "./ui";
import CardPreview from "./CardPreview";
import { isPreviewEnvironment } from "../config/environment";

function PixImage({ code }: { code: string }) {
  const qr = useMemo(() => {
    try {
      const m = qrcode(0, "M");
      m.addData(code);
      m.make();
      const n = m.getModuleCount();
      let d = "";
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++)
          if (m.isDark(y, x)) d += "M" + x + " " + y + "h1v1h-1z";
      return { d, size: n + 8 };
    } catch {
      return null;
    }
  }, [code]);
  return qr ? (
    <View style={{ alignSelf: "center" }}>
      <Svg
        width={192}
        height={192}
        viewBox={"-4 -4 " + qr.size + " " + qr.size}
      >
        <Rect x={-4} y={-4} width={qr.size} height={qr.size} fill="#fff" />
        <Path d={qr.d} fill="#001d19" />
      </Svg>
    </View>
  ) : null;
}
export default function InvoiceMethods({
  bill,
  id,
  open,
  copy,
  download,
  refresh,
  expiry,
}: {
  bill: Record<string, unknown>;
  id: string;
  open: boolean;
  copy: (code: string) => void;
  download: () => void;
  refresh: () => void;
  expiry: string;
}) {
  const reserved = bill.cartao_teste_exclusivo === true;
  const pix = reserved ? "" : String(bill.codigo_pix || "").trim();
  const line = reserved
    ? ""
    : String(bill.linha_digitavel || bill.codigo_barras || "").trim();
  const boleto = !reserved && !!(line || bill.pdf_boleto_url);
  const card = isPreviewEnvironment && open && reserved;
  const [choice, set] = useState<number>();
  const enabled = [!!pix, boleto, card];
  const active =
    choice != null && enabled[choice] ? choice : enabled.indexOf(true);
  return (
    <View style={{ gap: 14, marginTop: 18 }}>
      <Text style={{ color: Colors.text, fontWeight: "700", fontSize: 17 }}>
        Como deseja pagar?
      </Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {["Pix", "Boleto", "Cartão"]
          .slice(0, isPreviewEnvironment ? 3 : 2)
          .map((name, i) => (
            <TouchableOpacity
              key={name}
              accessibilityRole="button"
              accessibilityState={{
                selected: i === active,
                disabled: !enabled[i],
              }}
              disabled={!enabled[i]}
              onPress={() => set(i)}
              style={{
                flex: 1,
                alignItems: "center",
                paddingVertical: 12,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: i === active ? "#13ae82" : Colors.subtitle,
                backgroundColor: i === active ? "#00624e" : Colors.surface,
                gap: 6,
              }}
            >
              <Ionicons
                name={
                  (
                    [
                      "qr-code-outline",
                      "barcode-outline",
                      "card-outline",
                    ] as const
                  )[i]
                }
                size={22}
                color={i === active ? "#fff" : Colors.text}
              />
              <Text
                style={{
                  color: i === active ? "#fff" : Colors.text,
                  fontWeight: "700",
                }}
              >
                {name}
              </Text>
              {!enabled[i] && (
                <Text style={{ color: Colors.subtitle, fontSize: 11 }}>
                  Indisponível
                </Text>
              )}
            </TouchableOpacity>
          ))}
      </View>
      {reserved ? (
        <Text style={{ color: Colors.text }}>
          Esta fatura foi reservada para teste com cartão. Pix e boleto estão
          indisponíveis.
        </Text>
      ) : active < 0 ? (
        <Text style={{ color: Colors.text }}>
          Pagamento indisponível. Puxe para baixo para atualizar.
        </Text>
      ) : null}
      {active === 0 && (
        <>
          <PixImage code={pix} />
          {!!expiry && (
            <Text style={{ color: Colors.text }}>Pix válido até {expiry}</Text>
          )}
          <Button title="Copiar código Pix" onPress={() => copy(pix)} />
        </>
      )}
      {active === 1 && (
        <>
          {!!line && (
            <>
              <Text selectable style={{ color: Colors.text }}>
                {line}
              </Text>
              <Button
                title="Copiar linha digitável"
                onPress={() => copy(line)}
              />
            </>
          )}
          {!!bill.pdf_boleto_url && (
            <Button
              title="Abrir boleto"
              onPress={download}
              variant={line ? "secondary" : "primary"}
            />
          )}
        </>
      )}
      {active === 2 && <CardPreview id={id} onPaid={refresh} />}
    </View>
  );
}
