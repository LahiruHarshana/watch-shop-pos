type SaleLineForCogs = {
  quantity: number;
  lineTotalCents: number;
  unitCostCents?: number | null;
  costUnknown?: boolean | null;
};

export type SaleCogsBreakdown = {
  cogsCents: number;
  retailWithCostCents: number;
  retailMissingCostCents: number;
  linesMissingCost: number;
};

export function sumSaleLinesCogs(lineItems: SaleLineForCogs[]): SaleCogsBreakdown {
  let cogsCents = 0;
  let retailWithCostCents = 0;
  let retailMissingCostCents = 0;
  let linesMissingCost = 0;

  for (const line of lineItems) {
    const unknown = line.costUnknown === true || line.unitCostCents == null;
    if (unknown) {
      retailMissingCostCents += line.lineTotalCents;
      linesMissingCost += 1;
      continue;
    }
    cogsCents += line.quantity * (line.unitCostCents as number);
    retailWithCostCents += line.lineTotalCents;
  }

  return { cogsCents, retailWithCostCents, retailMissingCostCents, linesMissingCost };
}

export function sumSalesCogs(
  sales: { lineItems: SaleLineForCogs[] }[],
): SaleCogsBreakdown {
  let cogsCents = 0;
  let retailWithCostCents = 0;
  let retailMissingCostCents = 0;
  let linesMissingCost = 0;
  for (const sale of sales) {
    const part = sumSaleLinesCogs(sale.lineItems);
    cogsCents += part.cogsCents;
    retailWithCostCents += part.retailWithCostCents;
    retailMissingCostCents += part.retailMissingCostCents;
    linesMissingCost += part.linesMissingCost;
  }
  return { cogsCents, retailWithCostCents, retailMissingCostCents, linesMissingCost };
}