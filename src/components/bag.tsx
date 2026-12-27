import { useEffect, useId } from 'react';
import { Animated, Easing, useAnimatedValue } from 'react-native';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';

import { color } from '@/lib/theme';

const flare = 'M31 9C37 13 41 6 50 10C59 6 63 13 69 9L61 27H39Z';
const body = 'M40 31H60C80 42 93 60 93 76C93 90 79 96 50 96C21 96 7 90 7 76C7 60 20 42 40 31Z';
const AnimatedG = Animated.createAnimatedComponent(G);

/** The thumba. It fills with maize as money goes in. */
export function Bag({ size, fill, onBlue = false }: { size: number; fill: number; onBlue?: boolean }) {
  const id = useId().replace(/\W/g, '');
  const level = useAnimatedValue(0);
  useEffect(() => {
    Animated.timing(level, { toValue: Math.max(0, Math.min(1, fill)), duration: 1100, easing: Easing.out(Easing.exp), useNativeDriver: false }).start();
  }, [fill, level]);
  const y = level.interpolate({ inputRange: [0, 1], outputRange: [98, 28] });
  const cloth = onBlue ? '#4059DF' : color.mist;
  const cord = onBlue ? '#FFFFFF' : color.ink;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessible={false}>
      <Defs><ClipPath id={id}><Path d={body} /></ClipPath></Defs>
      <Path d={flare} fill={fill >= 1 ? color.maize : cloth} />
      <Path d={body} fill={cloth} />
      <G clipPath={`url(#${id})`}>
        <AnimatedG y={y as unknown as number}>
          <Path d="M-20 4C-5 -2 10 8 25 3C40 -2 55 8 70 3C85 -2 100 7 120 3V90H-20Z" fill={color.maize} />
        </AnimatedG>
      </G>
      <Rect x={35} y={25} width={30} height={8} rx={4} fill={cord} />
      <Path d="M62 30C70 32 72 38 69 44" stroke={cord} strokeWidth={4} strokeLinecap="round" fill="none" />
      <Path d="M41 51V81M61 51L42 68M49 62L62 81" stroke={onBlue && fill < 0.35 ? '#FFFFFF' : color.ink} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}
