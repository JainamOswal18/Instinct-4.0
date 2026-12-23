/** Line icons from the design. */
const PATHS = {
  panel: '<path d="M5 5h14l3 13H2zM12 5v13M3.6 11.5h16.8"/>',
  battery: '<rect x="3" y="7" width="16" height="11" rx="2.5"/><path d="M22 11v3M11.5 9.5 9 13h4l-2.5 3"/>',
  cool: '<rect x="2.5" y="4" width="19" height="8" rx="2.5"/><path d="M6 8.5h9M7 16c0 2-1.5 2-1.5 4M12 16c0 2-1.5 2-1.5 4M17 16c0 2-1.5 2-1.5 4"/>',
  car: '<path d="M3 16v-4l2.5-5.5h11L20 12l1.5 1v3zM3 12h17"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
  home: '<path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z"/>',
  bill: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
  help: '<path d="M4 5h16v11H11l-5 4v-4H4z"/>',
  doc: '<path d="M6 3h9l4 4v14H6zM9 12h7M9 16h7"/>',
  cam: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 5a3.5 3.5 0 0 1 0 6.5M18 14.5c2.3.8 3.5 2.6 3.5 5.5"/>',
  tool: '<path d="M14.5 6.5a4 4 0 0 0-5.3 5L3.5 17l3.5 3.5 5.5-5.7a4 4 0 0 0 5-5.3L15 12l-3-3z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.5-4.5 3.5-6.5 7.5-6.5s7 2 7.500 6.500"/>',
  bolt: '<path d="M13 3 5 13.500h6L10 21l8-10.500h-6z"/>',
  gift: '<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C9 7 7.500 5.500 8 4s3.500-.5 4 3c.5-3.500 3.500-4.500 4-3s-1 3-4 3"/>',
  shield: '<path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6zM9 12l2 2 4-4"/>',
  cal: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>',
  up: '<path d="M12 16V5M7.500 9 12 4.500 16.500 9M4 16v4h16v-4"/>',
  phone: '<path d="M6 3h3l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3C10 21 3 14 3 6a3 3 0 0 1 3-3z"/>',
  search: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5 5"/>',
  move: '<path d="M3 17V7h11v10zM14 10h4l3 3.500V17h-7"/><circle cx="7" cy="18" r="1.800"/><circle cx="17.500" cy="18" r="1.800"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  box: '<path d="m12 3 9 4.5v9L12 21l-9-4.5v-9zM3 7.5l9 4.5 9-4.5M12 12v9"/>',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flex: 'none' }} dangerouslySetInnerHTML={{ __html: PATHS[name] }} />;
}

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 64 64" style={{ flex: 'none' }}>
      <circle cx="32" cy="32" r="32" fill="#1746D1" />
      <path d="M21 45V22.5L42 43V26" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="42" cy="18.5" r="5.5" fill="#FFB81C" />
    </svg>
  );
}
