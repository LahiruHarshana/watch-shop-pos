import type { ClientSession } from "mongoose";
import { CreditLedger } from "@/models/CreditLedger";
import { Customer } from "@/models/Customer";

type LedgerType = "charge" | "payment" | "void";

async function loadCustomer(customerId: string, session?: ClientSession | null) {
  const query = Customer.findById(customerId);
  const customer = session ? await query.session(session) : await query;
  if (!customer) throw new Error("Customer not found");
  return customer;
}

async function appendLedger(
  input: {
    customerId: string;
    type: LedgerType;
    amountCents: number;
    description: string;
    performedBy: string;
    saleId?: string;
    paymentMethod?: "cash" | "card" | "bank_transfer";
    note?: string;
    clientRequestId?: string;
  },
  session?: ClientSession | null,
) {
  if (input.clientRequestId) {
    const existingQuery = CreditLedger.findOne({ clientRequestId: input.clientRequestId });
    const existing = session ? await existingQuery.session(session) : await existingQuery;
    if (existing) return { ledger: existing, customer: await loadCustomer(input.customerId, session) };
  }

  const customer = await loadCustomer(input.customerId, session);
  const prev = customer.outstandingCents ?? 0;
  let next = prev;
  if (input.type === "charge") next = prev + input.amountCents;
  else next = prev - input.amountCents;
  if (next < 0) {
    throw new Error("This action would make the customer's amount due negative.");
  }

  customer.outstandingCents = next;
  await customer.save(session ? { session } : undefined);

  const doc = {
    customerId: input.customerId,
    type: input.type,
    amountCents: input.amountCents,
    balanceAfterCents: next,
    saleId: input.saleId,
    description: input.description,
    paymentMethod: input.paymentMethod,
    note: input.note,
    performedBy: input.performedBy,
    clientRequestId: input.clientRequestId,
  };
  const created = session
    ? await CreditLedger.create([doc], { session })
    : await CreditLedger.create([doc]);
  return { ledger: created[0], customer };
}

export function postCreditCharge(
  input: {
    customerId: string;
    amountCents: number;
    saleId: string;
    invoiceNumber: string;
    performedBy: string;
    clientRequestId?: string;
  },
  session?: ClientSession | null,
) {
  return appendLedger(
    {
      customerId: input.customerId,
      type: "charge",
      amountCents: input.amountCents,
      saleId: input.saleId,
      description: `Credit sale ${input.invoiceNumber}`,
      performedBy: input.performedBy,
      clientRequestId: input.clientRequestId,
    },
    session,
  );
}

export function postCreditPayment(
  input: {
    customerId: string;
    amountCents: number;
    paymentMethod: "cash" | "card" | "bank_transfer";
    performedBy: string;
    note?: string;
    clientRequestId: string;
    receiptNumber: string;
  },
  session?: ClientSession | null,
) {
  return appendLedger(
    {
      customerId: input.customerId,
      type: "payment",
      amountCents: input.amountCents,
      paymentMethod: input.paymentMethod,
      note: input.note,
      description: `Payment received ${input.receiptNumber}`,
      performedBy: input.performedBy,
      clientRequestId: input.clientRequestId,
    },
    session,
  );
}

export function postCreditVoid(
  input: {
    customerId: string;
    amountCents: number;
    saleId: string;
    invoiceNumber: string;
    performedBy: string;
  },
  session?: ClientSession | null,
) {
  return appendLedger(
    {
      customerId: input.customerId,
      type: "void",
      amountCents: input.amountCents,
      saleId: input.saleId,
      description: `Void credit sale ${input.invoiceNumber}`,
      performedBy: input.performedBy,
    },
    session,
  );
}