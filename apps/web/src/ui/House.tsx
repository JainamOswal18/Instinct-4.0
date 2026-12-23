/** The home on the website, redrawn for the hour of the day. */
export function House({ hour }: { hour: number }) {
  const day = hour >= 6 && hour <= 17;
  const night = hour > 18;
  const angle = (Math.PI * (hour - 5)) / 13;
  const charge = hour < 7 ? 25 : hour <= 16 ? 25 + (hour - 6) * 7 : Math.max(25, 95 - (hour - 16) * 12);
  const sx = night ? 560 : 90 + (hour - 5) * 36;
  const sy = night ? 70 : Math.round(215 - Math.sin(angle) * 165);
  const orb = night ? '#E9EEFA' : '#FFB81C';
  const panel = day ? '#2F62E8' : '#1A2C5C';
  const glass = hour >= 18 || hour < 6 ? '#FFD56B' : '#CFE4FA';
  const cool = hour > 11 && hour < 23 ? 1 : 0;
  const wire = day ? '#F2A100' : '#4FD1B8';
  const bh = Math.round(charge * 0.6);
  const by = 422 - bh;
  return (
    <svg role="img" aria-label="A home with solar panels, a battery, an air conditioner and an electric car" viewBox="0 0 640 470" style={{ width: '100%', display: 'block', overflow: 'visible' }}>
    <circle cx={sx} cy={sy} r="34" fill={orb} style={{ transition: 'cx .4s,cy .4s' }}></circle>
    <path d="M-3000 432h7000v39H-3000z" fill="#0A7468"></path>
    <path d="M140 212h330v220H140z" fill="#FFFDF7"></path><path d="M470 292h140v140H470z" fill="#E4E9F5"></path>
    <path d="M108 222 236 96h252l-14 126z" fill="#24365C"></path><path d="M462 292 480 262h146l-6 30z" fill="#24365C"></path>
    <g fill={panel} stroke="#DDE6FF" strokeWidth="3"><path d="m190 200 32-34h62l-14 34zM230 158l32-34h54l-14 34zM282 200l14-34h62l-6 34zM310 158l14-34h56l-6 34zM366 200l6-34h62l-3 34zM384 158l6-34h54l-4 34z"></path></g>
    <path d="M176 262h84v66h-84zM292 262h70v66h-70z" fill={glass}></path><path d="M218 262v66M176 295h84M327 262v66" stroke="#24365C" strokeWidth="4"></path>
    <path d="M292 352h62v80h-62z" fill="#1746D1"></path><circle cx="343" cy="394" r="4" fill="#FFB81C"></circle>
    <rect x="384" y="244" width="70" height="26" rx="7" fill="#fff" stroke="#24365C" strokeWidth="4"></rect><path d="M396 282c0 9-6 9-6 18M418 282c0 9-6 9-6 18M440 282c0 9-6 9-6 18" fill="none" stroke="#4E8FD8" strokeWidth="4" strokeLinecap="round" opacity={cool}></path>
    <rect x="168" y="352" width="56" height="80" rx="9" fill="#24365C"></rect><rect x="178" y={by} width="36" height={bh} rx="4" fill="#4FD1B8" style={{ transition: 'y .4s,height .4s' }}></rect>
    <path d="M196 200v152M224 392h40v-50" fill="none" stroke={wire} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="2 11"></path>
    <path d="M494 412v-26l18-30h64l22 30h10v26z" fill="#F2A100"></path><path d="m520 382 10-16h34l12 16z" fill="#DCE8FA"></path><circle cx="518" cy="414" r="15" fill="#10203A"></circle><circle cx="584" cy="414" r="15" fill="#10203A"></circle><path d="M482 330v40h14" fill="none" stroke="#1746D1" strokeWidth="5" strokeLinecap="round"></path><rect x="472" y="304" width="20" height="30" rx="5" fill="#1746D1"></rect>
    <path d="M62 432V196M34 220h56M42 244h40" stroke="#24365C" strokeWidth="7" strokeLinecap="round"></path><path d="M88 220q32 26 54 30" fill="none" stroke="#24365C" strokeWidth="3"></path>
    </svg>
  );
}
