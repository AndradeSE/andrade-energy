import { useState } from "react";
import {
  ArrowRight,
  ChartNoAxesCombined,
  Sun,
  LogOut,
  Search,
  Rows3,
  LayoutGrid,
  Star,
} from "lucide-react";
import "./directory.css";

type Workspace = "COMERCIAL" | "USINAS";
type Row = Record<string, unknown>;
function read(key: string): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}
function save(key: string, values: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(values));
  } catch {
    /* armazenamento opcional */
  }
}
export function AdminWorkspaceChoice({
  name,
  account,
  onChoose,
  onLogout,
}: {
  name?: string;
  account: string;
  onChoose: (w: Workspace) => void;
  onLogout: () => void;
}) {
  const key = "portal:last:" + account;
  const last = read(key)[0];
  return (
    <main className="ae-choice">
      <header>
        <img src="/andrade-energy-logo-v2.png" alt="Andrade Energy" />
        <button onClick={onLogout}>
          <LogOut size={17} />
          Sair da conta
        </button>
      </header>
      <section>
        <small>ACESSO ADMINISTRATIVO</small>
        <h1>Olá, {name?.trim().split(" ")[0] || "Administrador"}!</h1>
        <p>Escolha o ambiente que deseja acessar.</p>
        <div className="ae-options">
          {(["COMERCIAL", "USINAS"] as const).map((w) => {
            const solar = w === "USINAS";
            return (
              <button
                key={w}
                onClick={() => {
                  save(key, [w]);
                  onChoose(w);
                }}
              >
                <div className={solar ? "ae-photo" : "ae-commercial"}>
                  {!solar && (
                    <svg
                      viewBox="0 0 480 170"
                      preserveAspectRatio="none"
                      aria-hidden="true"
                    >
                      {[42, 61, 52, 84, 72, 105, 124, 110, 140, 154].map(
                        (v, i) => (
                          <rect
                            key={i}
                            x={i * 48 + 12}
                            y={185 - v}
                            width="27"
                            height={v}
                            rx="5"
                            fill="#93f8c8"
                            opacity=".19"
                          />
                        ),
                      )}
                      <path
                        d="M0 131 L72 100 120 110 216 67 264 79 312 50 360 58 456 12"
                        fill="none"
                        stroke="#affacf"
                        strokeWidth="3"
                      />
                      <circle cx="456" cy="12" r="6" fill="#fff" />
                    </svg>
                  )}
                  {last === w && <span>Último acesso</span>}
                </div>
                <div className="ae-description">
                  <i>{solar ? <Sun /> : <ChartNoAxesCombined />}</i>
                  <strong>
                    {solar ? "Gestão de Usinas" : "Gestão Comercial"}
                  </strong>
                  <p>
                    {solar
                      ? "Acompanhe geração, clientes, unidades consumidoras, faturas e rateios."
                      : "Gerencie planos, assinaturas, mensalidades, equipe e contas geradoras."}
                  </p>
                  <b>
                    Acessar ambiente <ArrowRight size={19} />
                  </b>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}

const str = (v: unknown) =>
  typeof v === "string" || typeof v === "number" ? String(v).trim() : "";
const normalize = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function AccessPicker({
  rows,
  account,
  plant,
  label,
  render,
}: {
  rows: Row[];
  account: string;
  plant: boolean;
  label: string;
  render: (r: Row) => React.ReactNode;
}) {
  const key = "portal:picker:" + account + ":" + plant;
  const [stars, setStars] = useState(() => read(key));
  const [only, setOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [list, setList] = useState(false);
  const [status, setStatus] = useState("");
  const fav = (row: Row) => stars.includes(str(row.id));
  const visible = rows
    .filter(
      (r) =>
        (!only || fav(r)) &&
        (!status || r.status === status) &&
        normalize(
          [
            r.nome,
            r.apelido,
            r.numero_instalacao,
            r.numero,
            r.endereco,
            r.distribuidora,
          ].join(" "),
        ).includes(normalize(query.trim())),
    )
    .sort((a, b) => Number(fav(b)) - Number(fav(a)));
  return (
    <section className="ae-pick" aria-label={label}>
      <div className="ap-tools">
        <label>
          <Search size={18} />
          <input
            aria-label="Buscar"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              plant
                ? "Nome, instalação ou endereço"
                : "Apelido, número da UC ou endereço"
            }
          />
        </label>
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">Todos os status</option>
          {[...new Set(rows.map((r) => str(r.status)).filter(Boolean))].map(
            (s) => (
              <option key={s} value={s}>
                {s[0] + s.slice(1).toLowerCase().replaceAll("_", " ")}
              </option>
            ),
          )}
        </select>
        <button aria-pressed={only} onClick={() => setOnly(!only)}>
          <Star size={16} />
          Favoritas
        </button>
        <button
          aria-label="Cards"
          aria-pressed={!list}
          onClick={() => setList(false)}
        >
          <LayoutGrid size={18} />
        </button>
        <button
          aria-label="Lista"
          aria-pressed={list}
          onClick={() => setList(true)}
        >
          <Rows3 size={18} />
        </button>
      </div>
      <p aria-live="polite">
        {label} · {visible.length} de {rows.length}
      </p>
      <div className={"plant-picker-grid" + (list ? " ap-list" : "")}>
        {visible.map((r) => (
          <div className="ap-cell" key={str(r.id)}>
            <button
              className="ap-star"
              aria-label={"Favoritar " + str(r.nome || r.apelido || r.numero)}
              aria-pressed={fav(r)}
              onClick={() => {
                const next = fav(r)
                  ? stars.filter((x) => x !== str(r.id))
                  : [...stars, str(r.id)];
                setStars(next);
                save(key, next);
              }}
            >
              <Star size={18} fill={fav(r) ? "currentColor" : "none"} />
            </button>
            {render(r)}
          </div>
        ))}
      </div>
      {!visible.length && rows.length > 0 && (
        <button
          onClick={() => {
            setOnly(false);
            setQuery("");
            setStatus("");
          }}
        >
          Nenhum resultado. Limpar filtros
        </button>
      )}
    </section>
  );
}
