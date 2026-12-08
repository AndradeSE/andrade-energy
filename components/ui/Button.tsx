import { ReactNode } from "react";
import { StyleSheet, Text, TouchableOpacityProps } from "react-native";
import { Pressable, TouchableOpacity } from "../assistant/AssistantNativeControls";

import { Colors, Radius, Spacing, Typography } from "../../theme";

type Props = TouchableOpacityProps & {
  title: string;
  icon?: ReactNode;
  solidDisabled?: boolean;
};

export default function Button({
  title,
  icon,
  style,
  disabled,
  solidDisabled = false,
  ...rest
}: Props) {
  if (solidDisabled) {
    return (
      <Pressable
        accessibilityRole="button"
        {...rest}
        disabled={disabled}
        accessibilityState={{ ...rest.accessibilityState, disabled: Boolean(disabled) }}
        style={[styles.button, disabled && styles.disabledSolid, style]}
      >
        {icon}
        <Text style={styles.text}>{title}</Text>
      </Pressable>
    );
  }
  return (
    <TouchableOpacity
      activeOpacity={0.9}
      disabled={disabled}
      style={[styles.button, disabled && (solidDisabled ? styles.disabledSolid : styles.disabled), style]}
      {...rest}
    >
      {icon}

      <Text style={styles.text}>
        {title}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 56,
    backgroundColor: Colors.primary,
    borderRadius: Radius.lg,
    justifyContent: "center",
    alignItems: "center",
    flexDirection: "row",
    paddingHorizontal: Spacing.lg,
  },
  disabled: { opacity: 0.42 },
  disabledSolid: { backgroundColor: '#8CC2A6' },

  text: {
    color: "#FFF",
    fontSize: Typography.body,
    fontWeight: "700",
    marginLeft: 8,
  },
});
