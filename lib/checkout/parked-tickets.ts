import { calculateSaleTotals, type DiscountType } from "@/lib/money/calculate-sale";
import { parseLkrInput } from "@/lib/money/format";

export const PARKED_TICKETS_STORAGE_KEY = "lumina.checkout.parked-tickets";
export const MAX_PARKED_TICKETS = 8;

export type CartLine = {
  productId: string;
  name: string;
  sku: string;
  unitPriceCents: number;
  quantity: number;
  lineDiscount?: { type: DiscountType; value: number };
};

export type ParkedTicketCustomer = {
  _id: string;
  customerNumber: string;
  name: string;
  phone?: string;
  outstandingCents: number;
};

export type ParkedTicket = {
  id: string;
  label: string;
  lines: CartLine[];
  cartDiscount: { type: DiscountType; value: string } | null;
  paymentMethod: "cash" | "card" | "bank_transfer";
  tendered: string;
  customer: ParkedTicketCustomer | null;
  useCredit: boolean;
  amountPaidNow: string;
};

export type ParkedTicketsState = {
  tickets: ParkedTicket[];
  activeId: string;
  nextSaleNumber: number;
};

function newId(): string {
  return `ticket_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createEmptyTicket(label: string): ParkedTicket {
  return {
    id: newId(),
    label,
    lines: [],
    cartDiscount: null,
    paymentMethod: "cash",
    tendered: "",
    customer: null,
    useCredit: false,
    amountPaidNow: "",
  };
}

export function defaultParkedState(): ParkedTicketsState {
  const ticket = createEmptyTicket("Sale 1");
  return { tickets: [ticket], activeId: ticket.id, nextSaleNumber: 2 };
}

export function loadParkedTicketsFromSession(): ParkedTicketsState {
  if (typeof sessionStorage === "undefined") return defaultParkedState();
  try {
    const raw = sessionStorage.getItem(PARKED_TICKETS_STORAGE_KEY);
    if (!raw) return defaultParkedState();
    const parsed = JSON.parse(raw) as ParkedTicketsState;
    if (!Array.isArray(parsed.tickets) || parsed.tickets.length === 0) return defaultParkedState();
    if (!parsed.tickets.some((t) => t.id === parsed.activeId)) {
      parsed.activeId = parsed.tickets[0]!.id;
    }
    parsed.tickets = parsed.tickets.map((ticket) => ({
      ...ticket,
      customer: ticket.customer ?? null,
      useCredit: ticket.useCredit ?? false,
      amountPaidNow: ticket.amountPaidNow ?? "",
    }));
    parsed.nextSaleNumber = Math.max(
      parsed.nextSaleNumber ?? 2,
      ...parsed.tickets.map((t) => {
        const m = /^Sale (\d+)$/.exec(t.label);
        return m ? Number(m[1]) + 1 : 2;
      }),
    );
    return parsed;
  } catch {
    return defaultParkedState();
  }
}

export function saveParkedTicketsToSession(state: ParkedTicketsState): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(PARKED_TICKETS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // quota or private mode — ignore
  }
}

export function ticketTotals(ticket: ParkedTicket) {
  const cartDisc = ticket.cartDiscount
    ? {
        type: ticket.cartDiscount.type,
        value:
          ticket.cartDiscount.type === "flat"
            ? parseLkrInput(ticket.cartDiscount.value)
            : Number(ticket.cartDiscount.value),
      }
    : undefined;
  return calculateSaleTotals(
    ticket.lines.map((c) => ({
      unitPriceCents: c.unitPriceCents,
      quantity: c.quantity,
      lineDiscount: c.lineDiscount,
    })),
    cartDisc,
  );
}

export function ticketItemCount(ticket: ParkedTicket): number {
  return ticket.lines.reduce((n, l) => n + l.quantity, 0);
}

export function hasTicketContent(ticket: ParkedTicket): boolean {
  return ticket.lines.length > 0;
}