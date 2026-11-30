import type { Achievement } from '../model/types';
import { formatAmount } from '../model/format';

/** How an achievement is named on screen. Wealth rungs are named by their amount. */
export function achievementTitle(
  a: Pick<Achievement, 'scope' | 'name' | 'target'>,
  currency: string,
  locale: string,
): string {
  const amount = formatAmount(a.target, currency, locale);
  switch (a.scope) {
    case 'wealth':
      return a.name || `Patrimonio de ${amount}`;
    case 'northStar':
      return `★ ${a.name}`;
    case 'bucket':
      return `${a.name}: ${amount}`;
  }
}
