export default function SolarMascot({busy=false}:{busy?:boolean}) {
  return <svg aria-hidden="true" className="solar-app-icon" viewBox="-5 -5 110 110" width="64" height="64">
    <defs><linearGradient id="solar-sea" x1="0" x2=".7" y1="1" y2="0"><stop stopColor="#00333a"/><stop offset=".48" stopColor="#005344"/><stop offset="1" stopColor="#009756"/></linearGradient></defs><circle cx="50" cy="50" r="49" fill="url(#solar-sea)"/><circle className="solar-ring" cx="50" cy="50" r="51" fill="none" stroke="#ffe36a" strokeWidth="3"/><path fill="#ffda16" d="M19 57a27 27 0 1 1 52 0C72 19 19 19 19 57"/><path fill="white" d="M18 77 45 30Q47 27 49 30L76 77H64L47 47 29 77Z"/><path fill="#83df00" stroke="#005344" strokeWidth="1.4" d="M21 78Q40 47 85 58Q76 65 57 68T21 78Z"/>
    <g transform="translate(65 15)"><g className="solar-spark"><path fill="#ffda16" d="M10 0Q11 9 20 10Q11 11 10 20Q9 11 0 10Q9 9 10 0"/></g></g>
    {busy && <circle className="solar-orbit" cx="50" cy="50" r="52" fill="none" stroke="#ffd633" strokeWidth="4" strokeLinecap="round" strokeDasharray="94 233"/>}
  </svg>;
}
