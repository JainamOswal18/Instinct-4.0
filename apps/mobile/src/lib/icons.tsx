import { SvgXml, Svg, Circle, Path } from 'react-native-svg';

const PATHS = {
  panel: '<path d="M5 5h14l3 13H2zM12 5v13M3.6 11.5h16.8"/>',
  battery: '<rect x="3" y="7" width="16" height="11" rx="2.5"/><path d="M22 11v3M11.5 9.5 9 13h4l-2.5 3"/>',
  home: '<path d="M3 11 12 4l9 7v9h-6v-6H9v6H3z"/>',
  bill: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
  cam: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  tool: '<path d="M14.5 6.5a4 4 0 0 0-5.3 5L3.5 17l3.5 3.5 5.5-5.7a4 4 0 0 0 5-5.3L15 12l-3-3z"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.5-4.5 3.5-6.5 7.5-6.5s7 2 7.500 6.500"/>',
  bolt: '<path d="M13 3 5 13.500h6L10 21l8-10.500h-6z"/>',
  cal: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>',
  phone: '<path d="M6 3h3l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3C10 21 3 14 3 6a3 3 0 0 1 3-3z"/>',
  shield: '<path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6zM9 12l2 2 4-4"/>',
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ name, size = 24, color }: { name: IconName; size?: number; color: string }) => (
  <SvgXml width={size} height={size} xml={`<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`} />
);
export const Logo = ({ size = 32 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 64 64">
    <Circle cx="32" cy="32" r="32" fill="#1746D1" />
    <Path d="M21 45V22.5L42 43V26" fill="none" stroke="#fff" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
    <Circle cx="42" cy="18.5" r="5.5" fill="#FFB81C" />
  </Svg>
);
