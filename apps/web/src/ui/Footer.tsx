import Link from 'next/link';
import { Logo } from './icons';

/** x, width, wall height, roof height, wall colour, panels on the roof, car outside. */
const HOMES: [number, number, number, number, string, boolean, boolean][] = [
  [20, 120, 62, 34, '#33477A', true, false], [172, 96, 84, 30, '#2A3C69', false, false], [300, 140, 58, 40, '#3B5089', true, true], [508, 104, 78, 32, '#2E4173', true, false],
  [640, 132, 62, 38, '#3B5089', true, true], [842, 100, 88, 28, '#2A3C69', false, false], [972, 134, 60, 40, '#33477A', true, false], [1136, 108, 76, 32, '#2E4173', true, true], [1312, 112, 62, 34, '#3B5089', true, false],
];
const GROUND = 160;

/** The street after dark. It closes the page that opens with one home in the morning. */
function Street() {
  return (
    <svg aria-hidden="true" viewBox="0 0 1440 166" preserveAspectRatio="xMidYMax slice" style={{ display: 'block', width: '100%', height: 'clamp(110px,12vw,170px)' }}>
      {HOMES.map(([x, w, h, r, wall, panels, car]) => {
        const top = GROUND - h;
        return (
          <g key={x}>
            <path d={`M${x} ${top}h${w}v${h}h-${w}z`} fill={wall} /><path d={`M${x - 12} ${top + 2}l${r * 0.7} -${r}h${w + 24 - r * 1.4}l${r * 0.7} ${r}z`} fill="#0A1430" />
            {panels && <><path d={`M${x} ${top - 6}l${(r - 14) * 0.7} -${r - 14}H${x + w - (r - 14) * 0.7}L${x + w} ${top - 6}z`} fill="#2F62E8" /><path d={`M${x + w / 3} ${top - 6}v-${r - 14}M${x + (w * 2) / 3} ${top - 6}v-${r - 14}`} stroke="#0A1430" strokeWidth="4" /></>}
            <path d={`M${x + 14} ${top + 16}h22v20h-22zM${x + w - 36} ${top + 16}h22v20h-22z`} fill="#FFD56B" /><path d={`M${x + w / 2 - 9} ${GROUND - 34}h18v34h-18z`} fill="#0A1430" />
            {car && <><path d={`M${x + w + 8} ${GROUND - 6}v-11l9 -13h24l10 13h6v11z`} fill="#F2A100" /><circle cx={x + w + 20} cy={GROUND - 5} r="6" fill="#0A1430" /><circle cx={x + w + 46} cy={GROUND - 5} r="6" fill="#0A1430" /></>}
          </g>
        );
      })}
      <path d={`M0 ${GROUND}h1440v6H0z`} fill="#0A7468" />
    </svg>
  );
}

export function Footer() {
  return (
    <footer className="foot">
      <div className="footsky">
        <div className="footin row" style={{ justifyContent: 'space-between', gap: '20px 48px', paddingTop: 'clamp(44px,5vw,72px)', paddingBottom: 'clamp(28px,3vw,40px)' }}>
          <div className="col" style={{ gap: 10 }}><h2 style={{ fontSize: 'clamp(27px,3.4vw,44px)' }}>See what your home would pay</h2><p style={{ maxWidth: '34em' }}>Six short steps to a price. The visit is free, and you decide after it.</p></div>
          <Link className="b1 footgo" href="/start">Get started</Link>
        </div>
        <Street />
      </div>
      <div className="footin footcols">
        <div className="col" style={{ gap: 12 }}><span className="brandmark" style={{ color: 'inherit' }}><Logo />EaaS Nexus</span><p className="dim" style={{ maxWidth: '26em' }}>Solar, battery, cooling and EV charging for a monthly subscription. We own the equipment and look after it.</p></div>
        <nav aria-label="Footer"><h3>On this page</h3><div className="footlinks">{[['What it costs', '#estimate'], ['Services', '#services'], ['How it works', '#how'], ['What you agree to', '#terms']].map(([t, href]) => <a key={t} href={href}>{t}</a>)}</div></nav>
        <div><h3>Sparks, smoke or a burning smell?</h3><p className="dim" style={{ marginTop: 10, maxWidth: '26em' }}>If it is safe, switch off the main switch. Stay away from the panels, leave the area and call <a style={{ padding: '12px 6px', margin: '0 -6px', fontWeight: 600 }} href="tel:112">112</a>.</p></div>
      </div>
      <div className="footin footend small dim"><span>This is a prototype. Prices are early estimates, not an offer. Payments and meter readings are simulated.</span><Link className="tapline" href="/engineer">For our engineers</Link></div>
    </footer>
  );
}
