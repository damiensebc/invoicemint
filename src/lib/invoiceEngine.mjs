/**
 * Invoice, VAT/Sales Tax, UK CIS Deduction & Late Payment Interest Engine
 */

export function calculateInvoiceTotals({
  items = [],
  discountPct = 0,
  taxPct = 0,
  cisDeductionPct = 0, // 0, 20, or 30 for UK CIS labour-only subcontractors
} = {}) {
  const subtotal = items.reduce((sum, item) => {
    const qty = Math.max(0, Number(item.qty) || 0);
    const rate = Math.max(0, Number(item.rate) || 0);
    return sum + qty * rate;
  }, 0);

  const disc = Math.min(100, Math.max(0, Number(discountPct) || 0));
  const discountAmount = subtotal * (disc / 100);
  const netAfterDiscount = Math.max(0, subtotal - discountAmount);

  const taxRate = Math.max(0, Number(taxPct) || 0);
  const taxAmount = netAfterDiscount * (taxRate / 100);

  const cisRate = Math.max(0, Number(cisDeductionPct) || 0);
  const cisAmount = netAfterDiscount * (cisRate / 100);

  const totalDue = Math.max(0, netAfterDiscount + taxAmount - cisAmount);

  return {
    subtotal,
    discountAmount,
    netAfterDiscount,
    taxAmount,
    cisAmount,
    totalDue,
  };
}

/**
 * UK Late Payment of Commercial Debts (Interest) Act 1998 estimator
 * Statutory interest = 8% + Bank of England base rate (input) + fixed debt recovery fee.
 */
export function calculateUkLatePayment({ invoiceAmount = 0, daysLate = 0, boeBaseRatePct = 4.5 } = {}) {
  const amt = Math.max(0, Number(invoiceAmount) || 0);
  const days = Math.max(0, Math.round(Number(daysLate) || 0));
  const annualRate = (8 + Number(boeBaseRatePct || 0)) / 100;
  const interest = amt * annualRate * (days / 365);
  const fixedFee = days === 0 || amt === 0 ? 0 : amt < 1000 ? 40 : amt < 10000 ? 70 : 100;
  return {
    annualRatePct: annualRate * 100,
    interest,
    fixedFee,
    totalClaimable: amt + interest + fixedFee,
  };
}
