import test from "node:test";
import assert from "node:assert/strict";
import { calculateInvoiceTotals, calculateUkLatePayment } from "../src/lib/invoiceEngine.mjs";

test("Invoice totals handle discount and 20% VAT", () => {
  const r = calculateInvoiceTotals({ items: [{ qty: 2, rate: 500 }], discountPct: 10, taxPct: 20 });
  assert.equal(r.subtotal, 1000);
  assert.equal(r.discountAmount, 100);
  assert.equal(r.netAfterDiscount, 900);
  assert.equal(r.taxAmount, 180);
  assert.equal(r.totalDue, 1080);
});

test("UK CIS 20% labour deduction computes net payable correctly", () => {
  const r = calculateInvoiceTotals({ items: [{ qty: 5, rate: 200 }], cisDeductionPct: 20 });
  assert.equal(r.subtotal, 1000);
  assert.equal(r.cisAmount, 200);
  assert.equal(r.totalDue, 800);
});

test("UK statutory late payment adds 8% + base rate interest and £70 fee on £2,000 debt", () => {
  const r = calculateUkLatePayment({ invoiceAmount: 2000, daysLate: 30, boeBaseRatePct: 4.5 });
  assert.equal(r.fixedFee, 70);
  assert.equal(r.annualRatePct, 12.5);
  assert.ok(r.interest > 20 && r.interest < 21);
});
