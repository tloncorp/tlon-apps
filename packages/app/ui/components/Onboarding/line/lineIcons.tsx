import type { ReactElement } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useLineColors } from './lineKit';

export type LineIconName =
  | 'apps'
  | 'phoneOff'
  | 'clock'
  | 'computer'
  | 'lock'
  | 'chatCheck'
  | 'sparkle'
  | 'code'
  | 'fileDown'
  | 'file'
  | 'people'
  | 'calendar'
  | 'mail'
  | 'branch'
  | 'page'
  | 'chevronRight';

// Drawn on a 24-unit square, shown at 22 pt with 1.4 pt lines.
const SHAPES: Record<LineIconName, ReactElement> = {
  apps: (
    <>
      <Rect x={4} y={4} width={6.5} height={6.5} rx={1.5} />
      <Rect x={13.5} y={4} width={6.5} height={6.5} rx={1.5} />
      <Rect x={4} y={13.5} width={6.5} height={6.5} rx={1.5} />
      <Rect x={13.5} y={13.5} width={6.5} height={6.5} rx={1.5} />
    </>
  ),
  phoneOff: (
    <>
      <Rect x={7} y={3} width={10} height={18} rx={2} />
      <Path d="M4.5 5.5l15 13" />
    </>
  ),
  clock: (
    <>
      <Circle cx={12} cy={12} r={8} />
      <Path d="M12 7.5V12l3 2" />
    </>
  ),
  computer: (
    <>
      <Rect x={3} y={4} width={18} height={12} rx={2} />
      <Path d="M8 20h8M12 16v4" />
    </>
  ),
  lock: (
    <>
      <Rect x={5} y={11} width={14} height={10} rx={2} />
      <Path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  chatCheck: (
    <>
      <Path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-4 3v-3H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" />
      <Path d="M9 11l2 2 4-4" />
    </>
  ),
  sparkle: (
    <Path d="M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z" />
  ),
  code: <Path d="M8.5 8L4.5 12l4 4M15.5 8l4 4-4 4M13.5 5.5l-3 13" />,
  fileDown: (
    <>
      <Path d="M6.5 3.5h7l4 4v13h-11z" />
      <Path d="M13.5 3.5v4h4" />
      <Path d="M12 11v6M9.5 14.5L12 17l2.5-2.5" />
    </>
  ),
  file: (
    <>
      <Path d="M6.5 3.5h7l4 4v13h-11z" />
      <Path d="M13.5 3.5v4h4M9 12h6M9 15.5h6" />
    </>
  ),
  people: (
    <>
      <Circle cx={9} cy={8} r={3.5} />
      <Path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
      <Path d="M16 4.5a3.5 3.5 0 0 1 0 7" />
      <Path d="M18 14.3c2.1.7 3.5 2.8 3.5 5.7" />
    </>
  ),
  calendar: (
    <>
      <Rect x={4} y={5.5} width={16} height={14.5} rx={2} />
      <Path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </>
  ),
  mail: (
    <>
      <Rect x={3.5} y={6} width={17} height={12.5} rx={2} />
      <Path d="M4 7l8 6 8-6" />
    </>
  ),
  branch: (
    <>
      <Circle cx={7} cy={5.5} r={2.2} />
      <Circle cx={7} cy={18.5} r={2.2} />
      <Circle cx={17} cy={8} r={2.2} />
      <Path d="M7 7.7v8.6M17 10.2c0 4.3-10 2.6-10 6.1" />
    </>
  ),
  page: (
    <>
      <Rect x={5.5} y={3.5} width={13} height={17} rx={2} />
      <Path d="M9 9h6M9 12.5h6M9 16h3.5" />
    </>
  ),
  chevronRight: <Path d="M9 5L16 12L9 19" />,
};

export function LineIcon({
  name,
  size = 22,
  color,
  strokeWidth = 1.4,
}: {
  name: LineIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const { ink } = useLineColors();
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color ?? ink}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {SHAPES[name]}
    </Svg>
  );
}
