export function pcm16Base64(samples: Float32Array, rate: number): string {
  if (!Number.isFinite(rate) || rate < 16000) throw new Error("Taxa de áudio inválida.");
  const count = Math.floor(samples.length * 16000 / rate);
  const bytes = new Uint8Array(count * 2), view = new DataView(bytes.buffer);
  for (let i = 0; i < count; i++) {
    const start = Math.floor(i * rate / 16000), end = Math.min(samples.length, Math.floor((i + 1) * rate / 16000));
    let sum = 0;
    for (let j = start; j < end; j++) sum += samples[j];
    const value = Math.max(-1, Math.min(1, sum / Math.max(1, end - start)));
    view.setInt16(i * 2, Math.round(value * (value < 0 ? 32768 : 32767)), true);
  }
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(""));
}
export function decodePcm16(data: string): Float32Array<ArrayBuffer> {
  if (data.length > 1_048_576) throw new Error("Áudio muito grande.");
  const binary = atob(data);
  if (!binary.length || binary.length % 2) throw new Error("Áudio PCM inválido.");
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0)), view = new DataView(bytes.buffer);
  const samples = new Float32Array(bytes.length / 2);
  for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
  return samples;
}
