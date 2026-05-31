import { describe, it, expect } from 'vitest';
import {
  AppError,
  ValidationError,
  NotFoundError,
  ConflictError,
  InvalidTransitionError,
} from './index';

describe('AppError', () => {
  it('should set message, code, and statusCode', () => {
    const err = new AppError('test', 'TEST_CODE', 500);
    expect(err.message).toBe('test');
    expect(err.code).toBe('TEST_CODE');
    expect(err.statusCode).toBe(500);
    expect(err.name).toBe('AppError');
  });

  it('should extend Error', () => {
    const err = new AppError('test', 'TEST', 500);
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(AppError);
  });

  it('should serialize to JSON', () => {
    const err = new AppError('test', 'TEST', 500);
    expect(err.toJSON()).toEqual({
      error: 'AppError',
      message: 'test',
      code: 'TEST',
      statusCode: 500,
    });
  });
});

describe('ValidationError', () => {
  it('should have statusCode 400', () => {
    const err = new ValidationError('invalid input');
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.name).toBe('ValidationError');
  });

  it('should extend AppError', () => {
    const err = new ValidationError('invalid');
    expect(err).toBeInstanceOf(AppError);
  });

  it('should include details in JSON', () => {
    const details = [{ field: 'price', message: 'must be positive' }];
    const err = new ValidationError('invalid', details);
    const json = err.toJSON();
    expect(json.details).toEqual(details);
  });
});

describe('NotFoundError', () => {
  it('should have statusCode 404', () => {
    const err = new NotFoundError('not found');
    expect(err.statusCode).toBe(404);
    expect(err.code).toBe('NOT_FOUND');
    expect(err.name).toBe('NotFoundError');
  });

  it('should extend AppError', () => {
    const err = new NotFoundError('not found');
    expect(err).toBeInstanceOf(AppError);
  });
});

describe('ConflictError', () => {
  it('should have statusCode 409', () => {
    const err = new ConflictError('conflict');
    expect(err.statusCode).toBe(409);
    expect(err.code).toBe('CONFLICT');
    expect(err.name).toBe('ConflictError');
  });

  it('should extend AppError', () => {
    const err = new ConflictError('conflict');
    expect(err).toBeInstanceOf(AppError);
  });
});

describe('InvalidTransitionError', () => {
  it('should have statusCode 422', () => {
    const err = new InvalidTransitionError('invalid transition');
    expect(err.statusCode).toBe(422);
    expect(err.code).toBe('INVALID_TRANSITION');
    expect(err.name).toBe('InvalidTransitionError');
  });

  it('should extend AppError', () => {
    const err = new InvalidTransitionError('invalid transition');
    expect(err).toBeInstanceOf(AppError);
  });
});
