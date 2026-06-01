import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('Outbox RMQ wiring contract', () => {
  it('publishes via shared orders exchange without declaring invoice-owned queue names', () => {
    const sourcePath = join(__dirname, 'outbox.module.ts');
    const source = readFileSync(sourcePath, 'utf8');

    expect(source).toContain('ORDER_EVENTS_EXCHANGE');
    expect(source).toContain('wildcards: true');
    expect(source).toContain("exchangeType: 'topic'");
    expect(source).not.toContain('invoice.order.events.queue');
    expect(source).not.toContain('invoice.dlx');
  });
});
