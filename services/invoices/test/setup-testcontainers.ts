import { MongoDBContainer, StartedMongoDBContainer } from '@testcontainers/mongodb';
import { RabbitMQContainer, StartedRabbitMQContainer } from '@testcontainers/rabbitmq';
import mongoose from 'mongoose';

let mongoContainer: StartedMongoDBContainer;
let rabbitContainer: StartedRabbitMQContainer;
let mongoUri: string;
let rabbitUri: string;
let initialized = false;

export async function setupTestContainers() {
  if (initialized) {
    return { mongoUri, rabbitUri };
  }

  mongoContainer = await new MongoDBContainer('mongo:7').start();
  mongoUri = mongoContainer.getConnectionString() + '?directConnection=true';

  rabbitContainer = await new RabbitMQContainer('rabbitmq:3-management').start();
  rabbitUri = rabbitContainer.getAmqpUrl();

  initialized = true;
  return { mongoUri, rabbitUri };
}

export async function teardownTestContainers() {
  if (mongoContainer) {
    try { await mongoContainer.stop(); } catch { /* ignore */ }
  }
  if (rabbitContainer) {
    try { await rabbitContainer.stop(); } catch { /* ignore */ }
  }
  initialized = false;
}

export async function truncateCollections(connection: mongoose.Connection) {
  if (connection.readyState !== 1) return;
  const collections = await connection.db!.collections();
  for (const collection of collections) {
    await collection.deleteMany({});
  }
}

export function getMongoUri() {
  return mongoUri;
}

export function getRabbitUri() {
  return rabbitUri;
}
