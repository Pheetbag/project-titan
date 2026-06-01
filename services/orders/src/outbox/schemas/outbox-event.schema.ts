import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { OutboxStatus } from '../outbox-status.enum';

@Schema({ timestamps: true, collection: 'outbox' })
export class OutboxEvent extends Document {
  @Prop({ required: true, type: String })
  aggregateId!: string;

  @Prop({ required: true, type: String })
  eventType!: string;

  @Prop({ required: true, type: MongooseSchema.Types.Mixed })
  payload!: Record<string, unknown>;

  @Prop({ required: true, type: String, enum: Object.values(OutboxStatus), default: OutboxStatus.Pending })
  status!: OutboxStatus;

  @Prop({ type: Date, default: null })
  lockedAt!: Date | null;

  createdAt!: Date;
}

export const OutboxEventSchema = SchemaFactory.createForClass(OutboxEvent);

OutboxEventSchema.index({ status: 1, lockedAt: 1, createdAt: 1 });
OutboxEventSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 604800, partialFilterExpression: { status: OutboxStatus.Processed } },
);
