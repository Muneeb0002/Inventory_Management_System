import { Prisma } from "../../generated/prisma/client";
import type { PrismaClient } from "../../generated/prisma/client";

const BUSINESS_TIME_ZONE = "Asia/Karachi";

function dateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

function offsetAt(timestamp: number) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(timestamp));
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"))
    - Math.floor(timestamp / 1000) * 1000;
}

function localMidnightUtc(year: number, month: number, day: number) {
  const localMidnightAsUtc = Date.UTC(year, month - 1, day);
  let result = localMidnightAsUtc;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const next = localMidnightAsUtc - offsetAt(result);
    if (next === result) break;
    result = next;
  }
  return new Date(result);
}

function todayBounds(now: Date) {
  const { year, month, day } = dateParts(now);
  const dateLabel = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return {
    date: dateLabel,
    start: localMidnightUtc(year, month, day),
    end: localMidnightUtc(year, month, day + 1),
  };
}

export function createDashboardService(prisma: PrismaClient) {
  return {
    async lowStock() {
      const rows = await prisma.$queryRaw<Array<{
        id: number;
        name: string;
        barcode: string;
        sku: string | null;
        currentStock: number;
        minThreshold: number;
        sellingPrice: Prisma.Decimal;
        categoryId: number;
        categoryName: string;
      }>>`SELECT p."id", p."name", p."barcode", p."sku", p."currentStock", p."minThreshold",
          p."sellingPrice", p."categoryId", c."name" AS "categoryName"
        FROM "Product" p
        JOIN "Category" c ON c."id" = p."categoryId"
        WHERE p."currentStock" <= p."minThreshold"
        ORDER BY p."currentStock" ASC, p."name" ASC`;
      return rows.map(({ categoryName, ...product }) => ({
          ...product,
          category: { id: product.categoryId, name: categoryName },
      }));
    },

    async dailySummary(now = new Date()) {
      const { date, start, end } = todayBounds(now);
      const invoiceWhere = { createdAt: { gte: start, lt: end } };
      const [revenueResult, soldItems, creditResult] = await Promise.all([
        prisma.invoice.aggregate({ where: invoiceWhere, _sum: { totalAmount: true }, _count: { _all: true } }),
        prisma.invoiceItem.findMany({
          where: { invoice: invoiceWhere },
          select: {
            productId: true,
            quantity: true,
            unitPrice: true,
            costPriceAtSale: true,
            product: { select: { name: true, barcode: true } },
          },
        }),
        prisma.customer.aggregate({ _sum: { creditBalance: true } }),
      ]);

      let estimatedNetProfit = new Prisma.Decimal(0);
      const topItems = new Map<number, {
        productId: number;
        name: string;
        barcode: string;
        quantitySold: number;
        revenue: Prisma.Decimal;
      }>();

      for (const item of soldItems) {
        const lineRevenue = new Prisma.Decimal(item.unitPrice).mul(item.quantity);
        estimatedNetProfit = estimatedNetProfit.plus(
          new Prisma.Decimal(item.unitPrice).minus(item.costPriceAtSale).mul(item.quantity),
        );
        const existing = topItems.get(item.productId);
        if (existing) {
          existing.quantitySold += item.quantity;
          existing.revenue = existing.revenue.plus(lineRevenue);
        } else {
          topItems.set(item.productId, {
            productId: item.productId,
            name: item.product.name,
            barcode: item.product.barcode,
            quantitySold: item.quantity,
            revenue: lineRevenue,
          });
        }
      }

      const topSellingItems = [...topItems.values()]
        .sort((a, b) => b.quantitySold - a.quantitySold || a.name.localeCompare(b.name))
        .slice(0, 5);

      return {
        date,
        timeZone: BUSINESS_TIME_ZONE,
        invoiceCount: revenueResult._count._all,
        totalDailyRevenue: revenueResult._sum.totalAmount ?? new Prisma.Decimal(0),
        estimatedNetProfit,
        totalPendingCustomerCredit: creditResult._sum.creditBalance ?? new Prisma.Decimal(0),
        topSellingItems,
      };
    },
  };
}
