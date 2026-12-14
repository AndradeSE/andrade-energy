import { useState } from "react";
import {
  ArrowRight,
  ChartNoAxesCombined,
  Sun,
  LogOut,
  Search,
  RefreshCw,
  LayoutGrid,
  Rows3,
  Star,
  House,
  Store,
  Factory,
  Tractor,
  Building2,
  MapPin,
  Zap,
  CircleCheck,
  PanelsTopLeft,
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
const number = (v: unknown) =>
  str(v) && Number.isFinite(Number(str(v).replace(",", ".")))
    ? Number(str(v).replace(",", "."))
    : null;
const fmt = (v: number) =>
  v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
function details(r: Row, plant: boolean) {
  const client = r.clientes as Row | null;
  const title = str(
    plant
      ? r.nome
      : r.apelido || r.titular || client?.nome || r.nome || r.titular_fatura,
  );
  const location =
    str(r.endereco) ||
    [r.cidade || r.municipio, r.uf].filter(Boolean).join(" • ");
  const code = str(plant ? r.numero_instalacao : r.numero);
  const status = str(r.status).replaceAll("_", " ").toLocaleLowerCase("pt-BR");
  const kind = normalize(str(r.classe_consumo || r.classe || r.tipo));
  const Icon = plant
    ? Sun
    : kind.includes("rural")
      ? Tractor
      : kind.includes("indust")
        ? Factory
        : kind.includes("comerc")
          ? Store
          : kind.includes("resid")
            ? House
            : Building2;
  return {
    r,
    title: title || (plant ? "Usina" : "Unidade consumidora"),
    location,
    code,
    status: status || "Sem status",
    Icon,
  };
}
export function Directory({
  rows,
  plant,
  account,
  onOpen,
  onDelete,
  refresh,
  loading,
  error,
}: {
  rows: Row[];
  plant: boolean;
  account: string;
  onOpen: (r: Row) => void;
  onDelete: (r: Row) => void;
  refresh: () => void;
  loading: boolean;
  error: string;
}) {
  const key = "portal:stars:" + account + ":" + plant;
  const [stars, setStars] = useState(() => read(key));
  const [only, setOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [table, setTable] = useState(false);
  const all = rows.map((r) => details(r, plant));
  const starred = (r: Row) => stars.includes(str(r.id));
  const q = normalize(query.trim());
  const list = all
    .filter(
      ({ r, status, title, location, code }) =>
        (!only || starred(r)) &&
        (!filter || filter === status) &&
        normalize(
          [
            title,
            location,
            code,
            r.distribuidora,
            status,
            r.titular,
            r.titular_fatura,
            (r.clientes as Row)?.nome,
          ].join(" "),
        ).includes(q),
    )
    .sort((a, b) => Number(starred(b.r)) - Number(starred(a.r)));
  const active = (s: string) => /^ativ[ao]$/.test(s);
  const power = rows.map((r) => number(r.potencia_kwp));
  const complete = plant && rows.length > 0 && power.every((v) => v !== null);
  const count = all.filter((x) => active(x.status)).length;
  const metric = plant ? "Potência instalada" : "Distribuidoras";
  const total = plant
    ? complete
      ? fmt(power.reduce<number>((a, b) => a + (b ?? 0), 0)) + " kWp"
      : "—"
    : new Set(rows.map((r) => str(r.distribuidora)).filter(Boolean)).size;
  return (
    <section className="ae-dir">
      {!error && !loading && (
        <div className={plant ? "ae-summary ae-solar" : "ae-summary"}>
          <div>
            <PanelsTopLeft />
            <span>
              {plant ? "Usinas" : "Unidades consumidoras"}
              <strong>{rows.length}</strong>
            </span>
          </div>
          <div>
            <CircleCheck />
            <span>
              Ativas<strong>{count}</strong>
            </span>
          </div>
          <div>
            <Zap />
            <span>
              {metric}
              <strong>{total}</strong>
            </span>
          </div>
        </div>
      )}
      <div className="ae-tools">
        <label>
          <Search size={18} />
          <input
            aria-label="Buscar"
            placeholder={
              plant
                ? "Nome, instalação ou cidade"
                : "Titular, número da UC ou endereço"
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label="Filtrar por status"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="">Todos os status</option>
          {[...new Set(all.map((x) => x.status))].map((s) => (
            <option key={s} value={s}>
              {s[0].toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
        <button aria-pressed={only} onClick={() => setOnly(!only)}>
          <Star size={17} />
          Favoritas
        </button>
        <button
          aria-label="Atualizar"
          title="Atualizar"
          onClick={() => {
            setFilter("");
            refresh();
          }}
        >
          <RefreshCw size={17} />
        </button>
        <button
          aria-label="Cards"
          title="Cards"
          aria-pressed={!table}
          onClick={() => setTable(false)}
        >
          <LayoutGrid size={17} />
        </button>
        <button
          aria-label="Tabela"
          title="Tabela"
          aria-pressed={table}
          onClick={() => setTable(true)}
        >
          <Rows3 size={17} />
        </button>
      </div>
      {loading || error ? (
        <p role="status">{error || "Carregando dados…"}</p>
      ) : (
        <>
          <p aria-live="polite">
            {list.length} de {rows.length} {plant ? "usinas" : "unidades"}
          </p>
          {!list.length ? (
            <p>
              Nenhum registro encontrado.{" "}
              {rows.length > 0 && (
                <button
                  onClick={() => {
                    setQuery("");
                    setOnly(false);
                    setFilter("");
                  }}
                >
                  Limpar filtros
                </button>
              )}
            </p>
          ) : (
            <div className={table ? "ae-rows" : "ae-grid"}>
              {list.map(({ r, title, location, code, Icon, status }, i) => {
                const fav = starred(r);
                const extra = plant
                  ? number(r.potencia_kwp)
                  : number(r.percentual_rateio ?? r.percentual);
                const generation = number(r.energia_gerada ?? r.energiaGerada);
                const discount = number(r.desconto_percentual ?? r.desconto);
                return (
                  <article key={str(r.id) || i}>
                    <div className="ae-head">
                      <i>
                        <Icon size={22} />
                      </i>
                      <span
                        className={
                          active(status)
                            ? "ae-good"
                            : /pend|atras|venc/.test(status)
                              ? "ae-warn"
                              : ""
                        }
                      >
                        {status}
                      </span>
                      {str(r.id) && (
                        <button
                          aria-pressed={fav}
                          aria-label={"Favoritar " + title}
                          onClick={() => {
                            const next = fav
                              ? stars.filter((x) => x !== str(r.id))
                              : [...stars, str(r.id)];
                            setStars(next);
                            save(key, next);
                          }}
                        >
                          <Star
                            size={18}
                            fill={fav ? "currentColor" : "none"}
                          />
                        </button>
                      )}
                    </div>
                    <div className="ae-ident">
                      <strong>{title}</strong>
                      <span>
                        {plant ? "Instalação" : "UC"} {code || "—"}
                      </span>
                      {location && (
                        <span>
                          <MapPin size={14} />
                          {location}
                        </span>
                      )}
                    </div>
                    <div className="ae-facts">
                      <span>
                        Distribuidora<b>{str(r.distribuidora) || "—"}</b>
                      </span>
                      {extra !== null && (
                        <span>
                          {plant ? "Potência" : "Rateio"}
                          <b>
                            {fmt(extra)}
                            {plant ? " kWp" : "%"}
                          </b>
                        </span>
                      )}
                      {plant && generation !== null && (
                        <span>
                          Geração<b>{fmt(generation)} kWh</b>
                        </span>
                      )}
                      {!plant && discount !== null && (
                        <span>
                          Desconto<b>{fmt(discount)}%</b>
                        </span>
                      )}
                    </div>
                    <footer>
                      <button onClick={() => onOpen(r)}>
                        Ver detalhes <ArrowRight size={16} />
                      </button>
                      {plant && (
                        <button
                          className="ae-delete"
                          onClick={() => onDelete(r)}
                        >
                          Excluir
                        </button>
                      )}
                    </footer>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
