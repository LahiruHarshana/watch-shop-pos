import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const CreditLedgerSchema = new Schema(
  {
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true },
    type: { type: String, enum: ["charge", "payment", "void"], required: true },
    amountCents: { type: Number, required: true, min: 1 },
    balanceAfterCents: { type: Number, required: true, min: 0 },
    saleId: { type: Schema.Types.ObjectId, ref: "Sale" },
    description: { type: String, required: true, trim: true },
    paymentMethod: { type: String, enum: ["cash", "card", "bank_transfer"] },
    note: { type: String, trim: true },
    performedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    clientRequestId: { type: String, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

CreditLedgerSchema.index({ customerId: 1, createdAt: -1 });
CreditLedgerSchema.index({ clientRequestId: 1 }, { unique: true, sparse: true });
CreditLedgerSchema.index({ saleId: 1 });

export type ICreditLedger = InferSchemaType<typeof CreditLedgerSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const CreditLedger: Model<ICreditLedger> =
  mongoose.models.CreditLedger ?? mongoose.model<ICreditLedger>("CreditLedger", CreditLedgerSchema);