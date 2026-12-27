import { requireNativeModule } from 'expo';

import type { ThumbaMoney } from './types';

export * from './types';

export default requireNativeModule<ThumbaMoney>('ThumbaMoney');
