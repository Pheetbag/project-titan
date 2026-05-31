import { describe, it, expect } from 'vitest';
import { envSchema } from './index';

describe('envSchema', () => {
  it('should accept valid env vars', () => {
    const result = envSchema.safeParse({
      MONGODB_URI: 'mongodb://localhost:27017/test',
      RABBITMQ_URI: 'amqp://guest:guest@localhost:5672',
      PORT: '3000',
      NODE_ENV: 'development',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.PORT).toBe(3000);
      expect(result.data.NODE_ENV).toBe('development');
    }
  });

  it('should apply defaults for PORT and NODE_ENV', () => {
    const result = envSchema.safeParse({
      MONGODB_URI: 'mongodb://localhost:27017/test',
      RABBITMQ_URI: 'amqp://guest:guest@localhost:5672',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.PORT).toBe(3000);
      expect(result.data.NODE_ENV).toBe('development');
    }
  });

  it('should reject missing MONGODB_URI', () => {
    const result = envSchema.safeParse({
      RABBITMQ_URI: 'amqp://guest:guest@localhost:5672',
    });
    expect(result.success).toBe(false);
  });

  it('should reject missing RABBITMQ_URI', () => {
    const result = envSchema.safeParse({
      MONGODB_URI: 'mongodb://localhost:27017/test',
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid MONGODB_URI (not starting with mongodb)', () => {
    const result = envSchema.safeParse({
      MONGODB_URI: 'http://localhost:27017/test',
      RABBITMQ_URI: 'amqp://guest:guest@localhost:5672',
    });
    expect(result.success).toBe(false);
  });

  it('should reject invalid NODE_ENV', () => {
    const result = envSchema.safeParse({
      MONGODB_URI: 'mongodb://localhost:27017/test',
      RABBITMQ_URI: 'amqp://guest:guest@localhost:5672',
      NODE_ENV: 'staging',
    });
    expect(result.success).toBe(false);
  });
});
