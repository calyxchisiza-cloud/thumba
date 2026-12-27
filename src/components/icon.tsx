import Svg, { Path } from 'react-native-svg';

import { iconPaths } from './icon-paths';

export type IconName = keyof typeof iconPaths;

export function Icon({ name, size = 24, color, weight = 2 }: { name: IconName; size?: number; color: string; weight?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      <Path d={iconPaths[name]} stroke={color} strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
