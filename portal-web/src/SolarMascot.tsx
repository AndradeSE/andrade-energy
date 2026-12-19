// Esfera 3D sóbria escolhida em 19/12 (igual aos apps): estrela dentro do círculo, sem anel extra.
export default function SolarMascot({busy=false}:{busy?:boolean}) {
  return <svg aria-hidden="true" className="solar-app-icon" viewBox="-6 -6 112 112" width="64" height="64">
    <defs>
      <radialGradient id="sm3-sphere" cx=".38" cy=".3" r=".8"><stop stopColor="#1fbf78"/><stop offset=".45" stopColor="#007a52"/><stop offset=".85" stopColor="#003a36"/><stop offset="1" stopColor="#002a28"/></radialGradient>
      <linearGradient id="sm3-gloss" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#fff" stopOpacity=".75"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></linearGradient>
      <linearGradient id="sm3-rim" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#ffffff" stopOpacity=".7"/><stop offset="1" stopColor="#003a36" stopOpacity=".6"/></linearGradient>
      <radialGradient id="sm3-sun" cx=".4" cy=".3" r=".75"><stop stopColor="#fff6b0"/><stop offset=".5" stopColor="#ffd616"/><stop offset="1" stopColor="#e09a00"/></radialGradient>
      <linearGradient id="sm3-mount" x1="0" x2="1" y1="0" y2="0"><stop stopColor="#ffffff"/><stop offset=".5" stopColor="#ffffff"/><stop offset=".5" stopColor="#d7e6e0"/><stop offset="1" stopColor="#c2d6ce"/></linearGradient>
      <filter id="sm3-drop" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="2.4" floodColor="#001a16" floodOpacity=".45"/></filter>
      <filter id="sm3-emboss" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="1.6" stdDeviation="1" floodColor="#00221d" floodOpacity=".55"/></filter>
    </defs>
    <g filter="url(#sm3-drop)"><circle cx="50" cy="50" r="49" fill="url(#sm3-rim)"/><circle cx="50" cy="50" r="46.5" fill="url(#sm3-sphere)"/></g>
    <g filter="url(#sm3-emboss)"><path fill="url(#sm3-sun)" d="M19 57a27 27 0 1 1 52 0C72 19 19 19 19 57"/><path fill="url(#sm3-mount)" d="M18 77 45 30Q47 27 49 30L76 77H64L47 47 29 77Z"/></g>
    <ellipse cx="44" cy="22" rx="30" ry="15" fill="url(#sm3-gloss)" opacity=".55"/>
    <g transform="translate(70 16) scale(.8)" filter="url(#sm3-emboss)"><g className="solar-spark"><path fill="url(#sm3-sun)" d="M10 0Q11 9 20 10Q11 11 10 20Q9 11 0 10Q9 9 10 0"/></g></g>
    {busy && <circle className="solar-orbit" cx="50" cy="50" r="52" fill="none" stroke="#ffd633" strokeWidth="4" strokeLinecap="round" strokeDasharray="94 233"/>}
  </svg>;
}
