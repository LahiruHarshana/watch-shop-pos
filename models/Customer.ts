import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

const CustomerSchema = new Schema(
  {
    customerNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, trim: true, lowercase: true },
    address: { type: String, trim: true },
    notes: { type: String, trim: true },
    outstandingCents: { type: Number, required: true, default: 0, min: 0 },
  },
  { timestamps: true },
);

CustomerSchema.index({ name: "text", phone: "text", customerNumber: "text" });
CustomerSchema.index({ phone: 1 }, { unique: true, sparse: true });

export type ICustomer = InferSchemaType<typeof CustomerSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const Customer: Model<ICustomer> =
  mongoose.models.Customer ?? mongoose.model<ICustomer>("Customer", CustomerSchema);