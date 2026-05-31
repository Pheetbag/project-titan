import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { OrderStatus } from '@project-titan/types';

@Schema({ timestamps: true, collection: 'orders' })
export class Order extends Document {
  @Prop({ required: true, type: Number })
  price!: number;

  @Prop({ required: true, type: Number })
  quantity!: number;

  @Prop({ required: true, type: String })
  product_id!: string;

  @Prop({ required: true, type: String })
  customer_id!: string;

  @Prop({ required: true, type: String, index: true })
  seller_id!: string;

  @Prop({ required: true, type: String, enum: Object.values(OrderStatus), default: OrderStatus.Created })
  status!: OrderStatus;

  createdAt!: Date;
  updatedAt!: Date;
}

export const OrderSchema = SchemaFactory.createForClass(Order);

OrderSchema.index({ seller_id: 1, createdAt: -1 });
OrderSchema.index({ customer_id: 1, createdAt: -1 });
