import { PipeTransform, Injectable } from '@nestjs/common';
import { ZodSchema, ZodError } from 'zod';
import { ValidationError } from '@project-titan/errors';

@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private schema: ZodSchema) {}

  transform(value: unknown) {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const details = result.error.issues.map((issue: ZodError['issues'][0]) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      throw new ValidationError('Validation failed', details);
    }
    return result.data;
  }
}
