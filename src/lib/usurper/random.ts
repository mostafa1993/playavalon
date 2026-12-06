/**
 * Usurper: the server's source of chance for dealing and shuffling.
 */

import { randomInt } from 'crypto';
import type { RandomInt } from './types';

export const secureRandomInt: RandomInt = (n) => randomInt(n);
