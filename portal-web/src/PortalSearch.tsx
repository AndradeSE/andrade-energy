import {ToolIcon} from "./PortalTools";
import { useEffect, useId, useRef, useState } from "react";

function normalize(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
}

export default function PortalSearch({ options, onSelect, searchable, onQuery }: { searchable:string[];onQuery:(area:string,q:string)=>void; options: string[]; onSelect: (section: string) => void }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const root = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const pages = [...new Set(options)].filter(option => normalize(option).includes(normalize(query)));
  const destinations=query.trim()?searchable.filter(i=>options.includes(i)):[];
  const matches=[...pages,...destinations.map(i=>"Buscar em "+i)];
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  function select(section: string) {
    const area=destinations.find(i=>section==="Buscar em "+i);
    if(area)onQuery(area,query.trim());else onSelect(section);
    setQuery(""); setOpen(false); setActive(-1);
  }
  return <form className="portal-global-search" ref={root} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onSubmit={event => {
    event.preventDefault();
    if (matches.length && (query.trim() || active >= 0)) select(matches[active >= 0 && matches[active] ? active : 0]);
    else setOpen(true);
  }}>
    <span aria-hidden="true"><ToolIcon name="search"/></span>
    <input ref={input} role="combobox" aria-label="Pesquisar no portal" aria-expanded={open} aria-controls={`${id}-results`} aria-autocomplete="list" aria-activedescendant={open && active >= 0 && matches[active] ? `${id}-${active}` : undefined}
      autoComplete="off" placeholder="Buscar no portal" value={query}
      onFocus={() => setOpen(true)}
      onChange={event => { setQuery(event.target.value); setActive(-1); setOpen(true); }}
      onKeyDown={event => {
        if (event.key === "Escape") { event.preventDefault(); setOpen(false); setActive(-1); }
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault(); setOpen(true);
          setActive(current => matches.length ? event.key === "ArrowDown" ? (current + 1) % matches.length : (current <= 0 ? matches.length : current) - 1 : -1);
        }
      }} />

    {open ? <div className="portal-search-dropdown">
      <small>{query.trim() ? `${matches.length} resultado${matches.length === 1 ? "" : "s"}` : "Acesse uma área do portal"}</small>
      <ul id={`${id}-results`} role="listbox" aria-label="Resultados da pesquisa">
        {matches.map((section, index) => <li key={section} role="option" id={`${id}-${index}`} aria-selected={active === index}
          onPointerDown={event => event.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => select(section)}>
          <span>{section}</span><span aria-hidden="true">↗</span>
        </li>)}
      </ul>
      {!matches.length ? <p role="status">Nenhum resultado encontrado. Tente outro termo.</p> : null}
    </div> : null}
  </form>;
}
