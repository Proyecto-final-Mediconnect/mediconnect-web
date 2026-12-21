import { describe, expect, it } from 'vitest';
import { apiError, INVALID_LINK_MESSAGE, readableApiMessage } from './apiError';
import { ApiError } from '../lib/httpClient';

describe('mensaje de un link mal formado (ENG-299)', () => {
  it('test_should_show_spanish_message_given_invalid_uuid_error', () => {
    expect(readableApiMessage('Validation failed (uuid is expected)')).toBe(INVALID_LINK_MESSAGE);
    expect(apiError(400, 'Validation failed (uuid is expected)').message).toBe(
      INVALID_LINK_MESSAGE,
    );
    expect(new ApiError(400, 'Validation failed (uuid v4 is expected)').message).toBe(
      INVALID_LINK_MESSAGE,
    );
  });

  it('test_should_keep_backend_message_given_other_error', () => {
    expect(apiError(409, 'Ese horario ya está reservado.').message).toBe(
      'Ese horario ya está reservado.',
    );
  });
});
