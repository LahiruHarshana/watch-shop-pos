import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const SupplierSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, trim: true },
    note: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

SupplierSchema.index({ name: 1 });

export type ISupplier = InferSchemaType<typeof SupplierSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const Supplier: Model<ISupplier> =
  mongoose.models.Supplier ?? mongoose.model<ISupplier>("Supplier", SupplierSchema);