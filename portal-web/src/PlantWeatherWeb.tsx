import {MapPin,Droplets,Wind} from "lucide-react"
import WeatherAtmosphere from "./WeatherAtmosphere";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { apiFetch } from "./apiClient";
import sunny from "./assets/weather/solar-sunny.png";
import cloudy from "./assets/weather/solar-cloudy.png";
import rainy from "./assets/weather/solar-rainy.png";
import night from "./assets/weather/solar-night.png";
import "./plant-weather.css";

type Weather = { umidade?:number; ventoKmh?:number; disponivel: boolean; tipo?: string; noite?: boolean; temperatura?: number; descricao?: string; regiao?: string; referencia?: string };
function WeatherSymbol({ type, rain }: { type: string; rain: boolean }) {
  return <svg viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {type === "sol" ? <><circle cx="16" cy="16" r="6"/><path d="M16 2v4M16 26v4M2 16h4M26 16h4M6 6l3 3M23 23l3 3M26 6l-3 3M9 23l-3 3"/></> : type === "noite" && !rain ? <path d="M24 23A12 12 0 0 1 10 5a12 12 0 1 0 14 18Z"/> : <><path d="M8 22a6 6 0 0 1 0-12h1a8 8 0 0 1 15 3 4.5 4.5 0 1 1 0 9H8Z"/>{rain ? <path d="m10 26-1 3m8-3-1 3m8-3-1 3"/> : null}</>}
  </svg>;
}
export default function PlantWeatherWeb({ consumer=false,apiUrl, token, plantId, name, userId, children, pickerFallback }: { consumer?:boolean; apiUrl: string; token?: string; plantId: string; name: string; userId: string; children?: ReactNode; pickerFallback?: string }) {
  const photoKey = "andrade:plant-cover:" + JSON.stringify([userId, plantId]);
  const [photo, setPhoto] = useState(() => {
    try { return localStorage.getItem(photoKey) ?? ""; } catch { return ""; }
  });
  const [photoError, setPhotoError] = useState("");
  const [savingPhoto, setSavingPhoto] = useState(false);

  async function changePhoto(file: File) {
    setSavingPhoto(true);
    setPhotoError("");
    try {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 20 * 1024 * 1024) {
        setPhotoError("Escolha uma imagem JPG, PNG ou WebP de até 20 MB.");
        return;
      }
      const bitmap = await createImageBitmap(file);
      try {
        const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas indisponível");
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const nextPhoto = canvas.toDataURL("image/webp", 0.82);
        localStorage.setItem(photoKey, nextPhoto);
        setPhoto(nextPhoto);
      } finally { bitmap.close(); }
    } catch { setPhotoError("Não foi possível abrir ou salvar a foto neste navegador."); }
    finally { setSavingPhoto(false); }
  }

  function removePhoto() {
    try {
      localStorage.removeItem(photoKey);
      setPhoto("");
      setPhotoError("");
    } catch { setPhotoError("Não foi possível remover a foto neste navegador."); }
  }

  const [weather, setWeather] = useState<Weather | null>(null);
  useEffect(() => {
    let controller: AbortController | undefined;
    let disposed = false;
    setWeather(null);
    async function load() {
      if (document.hidden || !plantId || !token) return;
      controller?.abort(); controller = new AbortController();
      try {
        const response = await apiFetch(`${apiUrl}/${consumer?"clientes/unidade":"usinas"}/${encodeURIComponent(plantId)}/clima`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal });
        if (!response.ok) throw Error();
        const value: Weather = await response.json();
        if (!disposed) setWeather(value);
      } catch { if (!disposed && !controller.signal.aborted) setWeather(null); }
    }
    void load();
    const interval = window.setInterval(() => void load(), 15 * 60_000);
    const visible = () => { if (!document.hidden) void load(); };
    document.addEventListener("visibilitychange", visible);
    return () => { disposed = true; controller?.abort(); clearInterval(interval); document.removeEventListener("visibilitychange", visible); };
  }, [apiUrl, token, plantId,consumer]);
  const fresh = weather?.disponivel && Number.isFinite(weather.temperatura) && ["sol", "nublado", "chuva", "noite"].includes(weather.tipo ?? "") && Math.abs(Date.now() - Date.parse(weather.referencia ?? "")) < 70 * 60_000;
  const type = fresh ? weather.noite ? "noite" : weather.tipo : "indisponivel";
  const image = photo || (!fresh && pickerFallback ? pickerFallback : type === "noite" ? night : type === "chuva" ? rainy : type === "sol" || /parcial/i.test(weather?.descricao??"") ? sunny : cloudy);
  const shade = type==="noite" ? "linear-gradient(rgba(4,13,48,.08),rgba(3,18,40,.14))" : "linear-gradient(transparent,rgba(2,25,18,.08))";
  const Cover = pickerFallback ? "span" : "section";
  return <Cover className={`plant-weather ${type}${pickerFallback ? " plant-picker-cover plant-weather-picker" : ""}${fresh && weather.tipo === "chuva" ? " has-rain" : ""}`} style={{ backgroundImage: `${shade},url(${image})` }} aria-label={consumer?"Clima regional da unidade":"Clima regional da usina"}>
    {fresh && <WeatherAtmosphere rain={weather.tipo==="chuva"} night={type==="noite"} sun={type==="sol"} description={weather.descricao??""}/> }
    {pickerFallback ? <><span className="plant-picker-climate">{fresh ? `${weather.descricao} · ${weather.temperatura}°C` : "Clima indisponível"}</span>{children}</> : <>
    <div className="ph-weather"><div><MapPin size={18}/> {fresh?weather.regiao:name}</div><strong>{fresh?weather.temperatura+"°":"—"} <WeatherSymbol type={type??"indisponivel"} rain={!!(fresh&&weather.tipo==="chuva")}/></strong><span>{fresh?weather.descricao:"Clima indisponível"}</span>
      {fresh&&<div className="ph-conditions">{weather.umidade!=null&&<span><Droplets size={18}/> {weather.umidade}%</span>}{weather.ventoKmh!=null&&<span><Wind size={18}/> {weather.ventoKmh} km/h</span>}</div>}</div>
    <div className="plant-weather-chip"><span aria-hidden="true"><WeatherSymbol type={type ?? "indisponivel"} rain={Boolean(fresh && weather.tipo === "chuva")} /></span><div><strong>{fresh ? `${weather.descricao} · ${weather.temperatura}°C` : "Clima indisponível"}</strong><small>{fresh ? weather.regiao : "Confira município e UF no endereço da usina"}</small></div></div>
    <h2>{name}</h2>
    <details><summary>Sobre o clima regional</summary><p>Estimativa pelo município/UF cadastrado, não medição local. Os cenários são ilustrativos. Rua, CEP e coordenadas particulares não são enviados ao provedor. Fonte: <a href="https://api.met.no/doc/License" target="_blank" rel="noreferrer">MET Norway · CC BY 4.0</a>. Base municipal: Municípios Brasileiros (MIT).</p>
      <div className="plant-weather-photo">
        <label>Foto do card <input type="file" accept="image/jpeg,image/png,image/webp" disabled={savingPhoto} onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void changePhoto(file);
        }} /></label>
        {photo ? <button type="button" disabled={savingPhoto} onClick={removePhoto}>Usar imagem padrão</button> : null}
        {photoError ? <small role="alert">{photoError}</small> : null}
      </div>
    </details>
    </>}
  </Cover>;
}
