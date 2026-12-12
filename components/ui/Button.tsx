import { ReactNode } from "react";
import { StyleSheet, Text, TouchableOpacityProps } from "react-native";
import { Pressable, TouchableOpacity } from "../assistant/AssistantNativeControls";

import { Colors, Radius, Spacing, Typography } from "../../theme";

type Props = TouchableOpacityProps & {
  title: string;
  icon?: ReactNode;
  solidDisabled?: boolean;
  /** Uma ação principal por tela; as demais usam secondary ou danger. */
  variant?: "primary" | "secondary" | "danger";
};

export default function Button({
  title,
  icon,
  style,
  disabled,
  solidDisabled = false,
  variant = "primary",
  ...rest
}: Props) {
  const base = [styles.button, variant === "secondary" && styles.secondary, variant === "danger" && styles.danger];
  const texto = [styles.text, variant === "secondary" && styles.textSecondary, variant === "danger" && styles.textDanger];
  if (solidDisabled) {
    return (
      <Pressable
        accessibilityRole="button"
        {...rest}
        disabled={disabled}
        accessibilityState={{ ...rest.accessibilityState, disabled: Boolean(disabled) }}
        style={[...base, disabled && (variant === "primary" ? styles.disabledSolid : styles.disabled), style]}
      >
        {icon}
        <Text style={texto}>{title}</Text>
      </Pressable>
    );
  }
  return (
    <TouchableOpacity
      accessibilityRole="button"
      activeOpacity={0.9}
      disabled={disabled}
      style={[...base, disabled && styles.disabled, style]}
      {...rest}
    >
      {icon}

      <Text style={texto}>
        {title}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 56,
    backgroundColor: Colors.primary,
    borderRadius: Radius.lg,
    justifyContent: "center",
    alignItems: "center",
    flexDirection: "row",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
  },
  secondary: { minHeight: 50, borderWidth: 1.5, borderColor: Colors.primary, backgroundColor: Colors.surface },
  danger: { minHeight: 48, backgroundColor: "transparent" },
  disabled: { opacity: 0.42 },
  disabledSolid: { backgroundColor: '#8CC2A6' },

  text: {
    flexShrink: 1,
    color: "#FFF",
    fontSize: Typography.body,
    fontWeight: "700",
    marginLeft: 8,
    textAlign: "center",
  },
  textSecondary: { color: Colors.primary },
  textDanger: { color: Colors.danger, fontSize: Typography.caption },
});
