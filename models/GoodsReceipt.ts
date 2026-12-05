import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const GoodsReceiptLineSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    name: { type: String, required: true },
    sku: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    totalCostCents: { type: Number, required: true, min: 0 },
    unitCostCents: { type: Number, required: true, min: 0 },
    stockAdjustmentId: { type: Schema.Types.ObjectId, ref: "StockAdjustment", required: false },
  },
  { _id: false },
);

const GoodsReceiptSchema = new Schema(
  {
    receiptNumber: { type: String, required: true, unique: true },
    supplierId: { type: Schema.Types.ObjectId, ref: "Supplier", required: true },
    receivedOn: { type: String, required: true },
    invoiceRef: { type: String, trim: true },
    note: { type: String, trim: true },
    lineItems: { type: [GoodsReceiptLineSchema], required: true },
    totalCostCents: { type: Number, required: true, min: 0 },
    receivedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

GoodsReceiptSchema.index({ receivedOn: -1 });
GoodsReceiptSchema.index({ supplierId: 1, receivedOn: -1 });

export type IGoodsReceipt = InferSchemaType<typeof GoodsReceiptSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const GoodsReceipt: Model<IGoodsReceipt> =
  mongoose.models.GoodsReceipt ??
  mongoose.model<IGoodsReceipt>("GoodsReceipt", GoodsReceiptSchema);