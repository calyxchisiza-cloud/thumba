/** Cobalt is the bag's cloth, maize is money you keep. Red and green only ever mean trouble and money in. */
export const color = {
  cobalt: '#1B34C8',
  cobaltDark: '#142796',
  ink: '#111A52',
  soft: '#4C578A',
  onBlue: '#FFFFFF',
  onBlueSoft: '#D5DDFF',
  maize: '#FFC83A',
  maizeWash: '#FFF1C9',
  onMaize: '#111A52',
  page: '#EDF0FB',
  card: '#FFFFFF',
  mist: '#DDE4FC',
  line: '#D3DAF3',
  edge: '#8C97C6',
  good: '#0A7547',
  goodWash: '#DAF3E5',
  bad: '#B92D18',
  badWash: '#FDE5DF',
};

/** One colour per place, so you know where money is before reading the name. */
export const accountColor: Record<string, string> = {
  airtel: '#C8102E', mpamba: '#0B7A35', nbm: '#7A1F5C', standard: '#0A4FB3', fdh: '#0E6E78', nbs: '#8A4B08',
  firstcapital: '#5B3FB8', ecobank: '#1C6A93', cdh: '#5A4A3F', centenary: '#A03A12', cash: '#3E5A1E',
};
export const colorOf = (provider: string, id: string) => accountColor[provider] ?? accountColor[id] ?? '#454F7D';

export const font = {
  medium: { fontFamily: 'RedHatDisplay', fontWeight: '500' },
  bold: { fontFamily: 'RedHatDisplay', fontWeight: '700' },
  black: { fontFamily: 'RedHatDisplay', fontWeight: '900' },
} as const;
