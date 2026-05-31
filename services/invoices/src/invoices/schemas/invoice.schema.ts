import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema({ timestamps: true, collection: 'invoices' })
export class Invoice extends Document {
  @Prop({ required: true, type: String })
  order_id!: string;

  @Prop({ type: Boolean, default: false })
  order_shipped!: boolean;

  @Prop({ type: String, default: null })
  file_uri!: string | null;

  @Prop({ type: Date, default: null })
  sent_timestamp!: Date | null;

  createdAt!: Date;
  updatedAt!: Date;
}

export const InvoiceSchema = SchemaFactory.createForClass(Invoice);

InvoiceSchema.index({ order_id: 1 }, { unique: true });
InvoiceSchema.index({ sent_timestamp: -1 });
