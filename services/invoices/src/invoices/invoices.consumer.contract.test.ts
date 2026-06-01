import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('Invoices consumer routing-key contract', () => {
  it('uses shared ORDER_ROUTING_KEYS constant for EventPattern', () => {
    const sourcePath = join(__dirname, 'invoices.consumer.ts');
    const source = readFileSync(sourcePath, 'utf8');

    expect(source).toContain('ORDER_ROUTING_KEYS');
    expect(source).toContain('@EventPattern(ORDER_ROUTING_KEYS.shipped)');
    expect(source).not.toContain("@EventPattern('order.shipped')");
  });
});
