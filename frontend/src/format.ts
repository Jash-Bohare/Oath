const nf = (dp: number) => new Intl.NumberFormat("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp });
const nf0 = nf(0);
const nf2 = nf(2);

/** 1,234.56 (absolute value). */
export const num = (n: number, dp = 2) => (dp === 0 ? nf0 : dp === 2 ? nf2 : nf(dp)).format(Math.abs(n));
/** +1,234.56 / −1,234.56 */
export const signed = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "") + num(n);
/** $1,234.56 / −$1,234.56 */
export const usd = (n: number) => (n < 0 ? "−$" : "$") + num(n);
/** +1.2% / −14.8% */
export const pct = (m: number) => (m < 0 ? "−" : "+") + (Math.abs(m) * 100).toFixed(1) + "%";

const dateFmt = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
const timeFmt = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
export const day = (t: number) => dateFmt.format(new Date(t * 1000));
export const hm = (t: number) => timeFmt.format(new Date(t * 1000));
export const range = (a: number, b: number) => `${day(a)}–${day(b)}`;
