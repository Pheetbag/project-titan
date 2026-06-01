import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, ClientSession } from 'mongoose';
import { OutboxEvent } from './schemas/outbox-event.schema';
import { OutboxStatus } from './outbox-status.enum';

@Injectable()
export class OutboxService {
  constructor(
    @InjectModel(OutboxEvent.name) private readonly outboxModel: Model<OutboxEvent>,
  ) {}

  async createEvent(
    session: ClientSession,
    aggregateId: string,
    eventType: string,
    payload: Record<string, unknown>,
  ): Promise<OutboxEvent> {
    const [event] = await this.outboxModel.create(
      [
        {
          aggregateId,
          eventType,
          payload,
          status: OutboxStatus.Pending,
        },
      ],
      { session },
    );
    return event;
  }
}
