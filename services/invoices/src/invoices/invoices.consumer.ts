import { Controller } from '@nestjs/common';
import { Ctx, EventPattern, Payload, RmqContext } from '@nestjs/microservices';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Invoice } from './schemas/invoice.schema';

interface OrderShippedPayload {
  order_id: string;
  previous_status: string;
  new_status: string;
  timestamp: string;
}

@Controller()
export class InvoicesConsumer {
  constructor(
    @InjectModel(Invoice.name) private readonly invoiceModel: Model<Invoice>,
  ) {}

  @EventPattern('order.shipped')
  async handleOrderShipped(
    @Payload() data: OrderShippedPayload,
    @Ctx() context: RmqContext,
  ): Promise<void> {
    const channel = context.getChannelRef();
    const originalMsg = context.getMessage();

    if (!data?.order_id) {
      // Permanent error: malformed payload — discard, do not requeue
      channel.nack(originalMsg, false, false);
      return;
    }

    try {
      // Upsert with order_shipped: true
      const invoice = await this.invoiceModel.findOneAndUpdate(
        { order_id: data.order_id },
        { $set: { order_shipped: true } },
        { upsert: true, returnDocument: 'after' },
      ).exec();

      // Check dispatch condition: both conditions met AND not yet dispatched
      if (invoice && invoice.file_uri && !invoice.sent_timestamp) {
        await this.invoiceModel.findOneAndUpdate(
          {
            order_id: data.order_id,
            order_shipped: true,
            file_uri: { $ne: null },
            sent_timestamp: null,
          },
          { $set: { sent_timestamp: new Date() } },
        ).exec();
      }

      channel.ack(originalMsg);
    } catch {
      // Transient error (e.g., DB unavailable) — requeue for retry
      channel.nack(originalMsg, false, true);
    }
  }
}
