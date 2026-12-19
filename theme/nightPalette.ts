export const night = {
  background: "#0B141B", surface: "#15232D", field: "#1C303C", border: "#3C5361",
  text: "#F1F5F9", muted: "#B4C5D3", green: "#54E2B3", warning: "#FFD279",
  danger: "#FF9FB2", link: "#92C9FF", header: "#0B332D",
} as const;

const foreground: Record<string,string> = {
  "#032f25": night.text, "#042f26": night.text, "#476259": night.muted,
  "#486359": night.muted, "#005c40": night.green, "#002f23": night.text,
  "#00684d": night.green, "#00844f": night.green, "#00694d": night.green,
  "#dc2626": night.danger, "#f59e0b": night.warning,
};
const surfaces: Record<string,string> = {
  "#c8f3d4": "#17483D", "#9ce8bc": "#216250",
  "rgba(247,249,247,0)": "rgba(11,20,27,0)", "rgba(247,249,247,0.85)": "rgba(11,20,27,0.85)",
  "rgba(255,255,255,0.96)": "rgba(21,35,45,0.96)",
  "#f7f9f7": night.background, "#f5f6f5": night.background, "#f8fafc": night.background,
  "#ffffff": night.surface, "#fff": night.surface, white: night.surface,
  "#cdf5d8": "#17483D", "#cef6d8": "#17483D", "#fee2e2": "#492332",
  "#fef3c7": "#49381E", "#004332": night.header, "#00583d": night.header,
  "#004b3b": night.header, "#00382f": "#072B27",
  "#d1ff83": "#18513D", "#008758": "#00694D",
};

// Transparent overlays, native Animated values, images and chart series keep their source values.
export function nightColor(value: unknown, role: "text"|"background"|"border" = "text"): unknown {
  if (typeof value !== "string") return value;
  const key = value.toLowerCase();
  const fixed = role === "text" ? foreground[key] : role === "background" ? surfaces[key] : undefined;
  if (fixed) return fixed;
  if (key === "black" && role === "text") return night.text;
  // Fundos brancos translúcidos (botões e cartões sobre o degradê do login) viram a cor de campo,
  // com a mesma transparência; véus e divisórias fracos (< 0.4) continuam como estão.
  const rgba = role === "background" ? /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/.exec(key) : null;
  if (rgba) {
    const [r,g,b,alpha] = rgba.slice(1).map(Number);
    return .2126*r + .7152*g + .0722*b >= 230 && alpha >= .4 ? `rgba(28,48,60,${alpha})` : value;
  }
  if (!/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/.test(key)) return value;
  const rgb = key.length === 4 ? key.slice(1).replace(/./g, c => c+c) : key.slice(1);
  const [r,g,b] = [0,2,4].map(i => parseInt(rgb.slice(i,i+2),16));
  const light = .2126*r + .7152*g + .0722*b;
  if (role === "border") return light > 170 ? night.border : value;
  if (role === "background") {
    if (light < 185) return value;
    if (r > b+26 && r > g+14) return g > b+32 ? "#49381E" : "#492332";
    if (b > r+16) return "#1E3851";
    if (g > r+16) return "#173D35";
    return night.field;
  }
  if (light >= 164) return value;
  if (r > g+34 && r > b+24) return g > b+46 ? night.warning : night.danger;
  if (b > r+38 && b > g+20) return night.link;
  if (g > r+44 && g > b+12) return night.green;
  return light < 80 ? night.text : night.muted;
}

type Style = Record<string,unknown>;
const cache = new WeakMap<object, Style>();
export function nightStyle(value: unknown): unknown {
  if (!value) return value;
  if (Array.isArray(value)) return value.map(nightStyle);
  if (typeof value === "function") return (...args: unknown[]) => nightStyle(value(...args));
  if (typeof value !== "object") return value;
  const saved = cache.get(value);
  if (saved) return saved;
  const source = value as Style;
  let result = source;
  for (const key of Object.keys(source)) {
    const role = key === "backgroundColor" ? "background" : key === "color" || key === "tintColor" ? "text"
      : key.startsWith("border") && key.endsWith("Color") ? "border" : null;
    if (!role) continue;
    const next = nightColor(source[key], role);
    if (next !== source[key]) {
      if (result === source) result = {...source};
      result[key] = next;
    }
  }
  cache.set(value,result);
  return result;
}
