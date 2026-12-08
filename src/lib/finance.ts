// Loan math used to verify representative examples in ads (Reg Z APR tolerance checks).

/** Level monthly payment for a fully amortizing loan. */
export function monthlyPayment(principal: number, annualRatePct: number, n: number): number {
  const i = annualRatePct / 100 / 12;
  if (i === 0) return principal / n;
  return (principal * i) / (1 - Math.pow(1 + i, -n));
}

/**
 * APR (actuarial, monthly compounding) implied by receiving `amountFinanced`
 * and repaying `n` level monthly payments of `payment`. Solved by bisection.
 */
export function impliedApr(amountFinanced: number, payment: number, n: number): number | null {
  if (payment * n <= amountFinanced) return payment * n === amountFinanced ? 0 : null;
  const pv = (i: number) => (i === 0 ? payment * n : (payment * (1 - Math.pow(1 + i, -n))) / i);
  let lo = 0;
  let hi = 1; // 1200% APR upper bound
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2;
    if (pv(mid) > amountFinanced) lo = mid;
    else hi = mid;
  }
  return ((lo + hi) / 2) * 12 * 100;
}

export const REG_Z_APR_TOLERANCE = 0.125; // 12 CFR 1026.22(a)(2): 1/8 of 1 percentage point

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export function usd(n: number, cents = true) {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  });
}
