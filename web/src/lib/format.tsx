/**
 * Numbers across Gluon: thousands are split by spaces (400 000), and very big numbers
 * (from 100 million) are shortened to «120 млн» / «1,2 млрд» with the exact value on hover.
 */

/** 1234567 → «1 234 567» (regular spaces). */
export const num = (n: number) => Math.round(n).toLocaleString('ru-RU').replace(/ | /g, ' ');

/** From this value numbers are shortened. */
export const BIG = 100_000_000;

const dec = (v: number) => (v >= 100 ? String(Math.round(v)) : v.toFixed(1).replace(/\.0$/, '').replace('.', ','));

/** 450 000 000 → «450 млн», 1 250 000 000 → «1,25 млрд»; smaller numbers are just split by spaces. */
export function compact(n: number, from = BIG): string {
  const a = Math.abs(n), s = n < 0 ? '−' : '';
  if (a < from) return `${s}${num(a)}`;
  if (a >= 1e9) return `${s}${dec(a / 1e9)} млрд`;
  if (a >= 1e6) return `${s}${dec(a / 1e6)} млн`;
  return `${s}${dec(a / 1e3)} тыс`;
}

/** Chart axis: short at any size (1,5 млн, 250 тыс, 900). */
export const axisNum = (v: number) => (Math.abs(v) >= 1e6 ? compact(v, 1e6) : Math.abs(v) >= 1e4 ? compact(v, 1e4) : num(v));

/**
 * A number on screen. Shortened from 100 млн, exact value in the tooltip.
 * value can also be a ready string like «450 000 000 сум» — its number part is found and shortened.
 */
export function Num({ value, unit, sign }: { value: number | string; unit?: string; sign?: boolean }) {
  if (typeof value === 'string') {
    const m = value.match(/^([+−-]?\s?)(\d[\d\s  ]*)(.*)$/);
    if (!m) return <>{value}</>;
    const n = Number(m[2].replace(/\D/g, ''));
    if (n < BIG) return <>{`${m[1]}${num(n)}${m[3]}`}</>;
    return <span title={`${m[1]}${num(n)}${m[3]}`} className="num-short">{`${m[1]}${compact(n)}${m[3]}`}</span>;
  }
  const head = sign && value > 0 ? '+' : '';
  const full = `${head}${value < 0 ? '−' : ''}${num(Math.abs(value))}${unit ? ` ${unit}` : ''}`;
  if (Math.abs(value) < BIG) return <>{full}</>;
  return <span title={full} className="num-short">{`${head}${compact(value)}${unit ? ` ${unit}` : ''}`}</span>;
}
