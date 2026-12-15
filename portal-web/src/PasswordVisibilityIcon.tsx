export default function PasswordVisibilityIcon({ visible }: { visible: boolean }) {
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {!visible ? <path d="M3 9c2.2 3 5.2 4.5 9 4.5s6.8-1.5 9-4.5M5 12l-2 3M9 13.2l-1 3.3M15 13.2l1 3.3M19 12l2 3" /> : <><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.5" /></>}
  </svg>;
}
