import { useEffect, useRef, useState, type PointerEvent } from "react";
import SolarMascot from "./SolarMascot";

const size = 64;
const margin = 12;
type Position = { x: number; y: number };
function clamp(position: Position): Position {
  const navigation = document.querySelector<HTMLElement>(".portal-mobile-tabs");
  const reserved = navigation && navigation.offsetHeight>0 && getComputedStyle(navigation).position === "fixed" ? Math.max(0, window.innerHeight - navigation.getBoundingClientRect().top) : 0;
  return { x: Math.max(margin, Math.min(position.x, window.innerWidth - size - margin)), y: Math.max(margin, Math.min(position.y, window.innerHeight - reserved - size - margin)) };
}
function initialPosition(): Position {
  return clamp({ x: window.innerWidth - size - 16, y: window.innerHeight - size - 16 });
}
export default function FloatingAssistantLauncher({ onOpen, busy, open = false, voiceActive = false, voiceLevel = 0 }: { onOpen: () => void; busy?: boolean; open?: boolean; voiceActive?: boolean; voiceLevel?: number }) {
  const [position, setPosition] = useState(initialPosition);
  const [dragging, setDragging] = useState(false);
  const gesture = useRef<{ id: number; x: number; y: number; origin: Position; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  useEffect(() => {
    const resize = () => setPosition(current => gesture.current ? clamp(current) : initialPosition());
    resize(); window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = gesture.current;
    if (!current || event.pointerId !== current.id) return;
    const dx = event.clientX - current.x, dy = event.clientY - current.y;
    if (!current.moved && Math.hypot(dx, dy) < 6) return;
    current.moved = true;
    setDragging(true);
    setPosition(clamp({ x: current.origin.x + dx, y: current.origin.y + dy }));
  }
  function finish(event: PointerEvent<HTMLButtonElement>) {
    if (gesture.current?.id !== event.pointerId) return;
    suppressClick.current = gesture.current.moved;
    gesture.current = null;
    setDragging(false);
  }
  return <button className={`solar-launch solar-launch-movable${dragging ? " is-dragging" : ""}${voiceActive ? " is-voice-active" : ""}`} style={{ left: position.x, top: position.y }} type="button" title="Solar · arraste para mover" aria-label={open ? "Fechar Solar" : voiceActive ? "Solar em conversa por voz, abrir controles" : "Conversar com Solar"} aria-description="Arraste para mover. Use as setas do teclado para reposicionar." aria-expanded={open} aria-controls="solar-web-panel"
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return;
      suppressClick.current = false;
      gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, origin: position, moved: false };
      event.currentTarget.setPointerCapture(event.pointerId);
    }} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
    onKeyDown={event => {
      const offsets: Record<string, Position> = { ArrowLeft: { x: -16, y: 0 }, ArrowRight: { x: 16, y: 0 }, ArrowUp: { x: 0, y: -16 }, ArrowDown: { x: 0, y: 16 } };
      const offset = offsets[event.key];
      if (offset) { event.preventDefault(); setPosition(current => clamp({ x: current.x + offset.x, y: current.y + offset.y })); }
    }} onClick={event => {
      if (suppressClick.current && event.detail !== 0) { suppressClick.current = false; return; }
      onOpen();
    }}><SolarMascot busy={busy} />{voiceActive ? <span className="solar-launch-dots" aria-hidden="true">{[1.2, 2.2, 1.6].map(gain => <i key={gain} style={{ transform: `scaleY(${1 + voiceLevel * gain})` }} />)}</span> : null}</button>;
}
