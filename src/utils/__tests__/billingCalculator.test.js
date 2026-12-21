import { describe, expect, it } from "vitest";
import { computeCartBilling } from "../billingCalculator";

describe("UserWebsite billingCalculator", () => {
    it("returns zeroed totals for empty carts", () => {
        const res = computeCartBilling([], { decimal: 2 });
        expect(res.subtotal).toBe(0);
        expect(res.grandTotal).toBe(0);
        expect(res.taxRows).toEqual([]);
    });

    it("computes subtotal, addons, before/after-tax charges, and exclusive taxes accurately", () => {
        const items = [
            {
                itemid: 1,
                itemname: "Burger",
                price: 10,
                quantity: 2,
                addons: [
                    { addonname: "Cheese", price: 1.5, selected: true },
                    { addonname: "Bacon", price: 2.0, selected: false },
                ],
                taxes: [],
            },
        ];
        const payload = {
            decimal: 2,
            taxApplicationMode: "branch_level",
            branchTaxes: [
                { taxid: 1, taxname: "VAT", taxtype: "percentage", taxcomputation: "exclusive", price: 10 },
            ],
            additionalCharges: [
                {
                    chargeid: 5,
                    chargename: "Packaging",
                    chargetype: "fixed",
                    applicationtiming: "before_tax",
                    chargevalue: 2,
                    status: true,
                    applicableDays: [
                        "Sunday",
                        "Monday",
                        "Tuesday",
                        "Wednesday",
                        "Thursday",
                        "Friday",
                        "Saturday",
                    ],
                },
            ],
        };

        const res = computeCartBilling(items, payload, "Takeaway");
        // subtotal = (10 + 1.5) * 2 = 23.00
        expect(res.subtotal).toBe(23);
        // beforeTax = 2.00 -> taxable base = 25.00 -> VAT 10% = 2.50 -> grandTotal = 27.50
        expect(res.totalExclusiveTax).toBe(2.5);
        expect(res.grandTotal).toBe(27.5);
    });

    it("enforces membership coupon stacking rules and deduplicates delivery charges", () => {
        const items = [{ itemid: 10, itemname: "Pasta", price: 20, quantity: 1 }];
        const payload = {
            decimal: 2,
            additionalCharges: [
                {
                    chargeid: 9,
                    chargename: "Delivery Fee",
                    chargetype: "fixed",
                    applicationtiming: "before_tax",
                    chargevalue: 5,
                    status: true,
                    applicableDays: [
                        "Sunday",
                        "Monday",
                        "Tuesday",
                        "Wednesday",
                        "Thursday",
                        "Friday",
                        "Saturday",
                    ],
                },
                {
                    chargeid: 9,
                    chargename: "Delivery Fee",
                    chargetype: "fixed",
                    applicationtiming: "before_tax",
                    chargevalue: 5,
                    status: true,
                    applicableDays: [
                        "Sunday",
                        "Monday",
                        "Tuesday",
                        "Wednesday",
                        "Thursday",
                        "Friday",
                        "Saturday",
                    ],
                },
            ],
        };

        const coupon = { couponcode: "SAVE5", discounttype: "fixed", discountvalue: 5 };
        const memberNoStack = {
            valid: true,
            memberCode: "GOLD01",
            membershipDiscountAmount: 4,
            allowCouponStacking: false,
        };

        const blockedRes = computeCartBilling(items, payload, "Delivery", coupon, memberNoStack);
        expect(blockedRes.couponBlockedByMembership).toBe(true);
        expect(blockedRes.discountAmount).toBe(0);
        // Net = 20 - 4 = 16; duplicate Delivery Fee deduplicated to single 5 => 21
        expect(blockedRes.grandTotal).toBe(21);

        const memberStack = { ...memberNoStack, allowCouponStacking: true };
        const stackedRes = computeCartBilling(items, payload, "Delivery", coupon, memberStack);
        expect(stackedRes.couponBlockedByMembership).toBe(false);
        expect(stackedRes.discountAmount).toBe(5);
        // Net = 20 - 4 - 5 = 11; single deduplicated Delivery Fee 5 => 16
        expect(stackedRes.grandTotal).toBe(16);
    });

    it("supports weighted scale items, 3-decimal currencies, and nearest_05 roundoff", () => {
        const items = [
            {
                itemid: 22,
                itemname: "Saffron Rice",
                pricingMode: "weight",
                price: 5.0,
                quantity: 0.45,
                scaleEmbeddedPrice: 2.345,
            },
        ];
        const payload = {
            decimal: 3,
            roundoff: { status: true, roundoffType: "nearest_05" },
        };
        const res = computeCartBilling(items, payload, "Takeaway");
        expect(res.subtotal).toBe(2.345);
        // 2.345 -> nearest 0.05 = 2.35
        expect(res.grandTotal).toBe(2.35);
        expect(res.roundoff.roundedAmount).toBe(0.005);
    });

    it("enforces loyalty stacking rules and special-day charge priority", () => {
        const today = new Date().toISOString().slice(0, 10);
        const items = [{ itemid: 5, itemname: "Steak", price: 50, quantity: 1 }];
        const payload = {
            decimal: 2,
            additionalCharges: [
                {
                    chargeid: 1,
                    chargename: "Regular Packaging",
                    chargetype: "fixed",
                    applicationtiming: "before_tax",
                    chargevalue: 2,
                    status: true,
                    applicableDays: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
                },
            ],
            specialDayCharges: [
                {
                    specialdayid: 8,
                    eventname: "Holiday Surcharge",
                    chargetype: "percentage",
                    applicationtiming: "after_tax",
                    chargevalue: 10,
                    status: true,
                    startdate: today,
                    enddate: today,
                },
            ],
            roundoff: { status: true, roundofftype: "round_down" },
        };
        const member = { valid: true, memberCode: "VIP", membershipDiscountAmount: 10, allowCouponStacking: true };
        const coupon = { couponcode: "SAVE5", discounttype: "fixed", discountvalue: 5 };
        const rewardBlocked = {
            valid: true,
            pointsToRedeem: 200,
            discountAmount: 4,
            allowStackWithMembership: false,
            allowStackWithCoupon: true,
        };

        const blocked = computeCartBilling(items, payload, "Dine-In", coupon, member, rewardBlocked);
        expect(blocked.loyaltyBlockedByMembership).toBe(true);
        expect(blocked.loyaltyPointsDiscount).toBe(0);
        // Net = 50 - 10 - 5 = 35; Special Day overrides Regular: 10% after_tax = 3.5 -> rawGrand 38.5 -> round_down 38
        expect(blocked.beforeTaxCharges).toEqual([]);
        expect(blocked.specialDayCharges).toHaveLength(1);
        expect(blocked.grandTotal).toBe(38);

        const rewardAllowed = { ...rewardBlocked, allowStackWithMembership: true };
        const stacked = computeCartBilling(items, payload, "Dine-In", coupon, member, rewardAllowed);
        expect(stacked.loyaltyPointsDiscount).toBe(4);
        expect(stacked.netSubtotal).toBe(31);
        // 31 + 10% (3.1) = 34.1 -> round_down = 34
        expect(stacked.grandTotal).toBe(34);
    });
});
