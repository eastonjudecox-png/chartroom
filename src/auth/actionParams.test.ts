import { describe, expect, it } from 'vitest';
import { readActionParams } from './actionParams';

describe('email action params', () => {
  it('reads mode and oobCode from the query string or the hash', () => {
    expect(readActionParams('?mode=verifyEmail&oobCode=abc', '')).toEqual({ mode: 'verifyEmail', oobCode: 'abc' });
    expect(readActionParams('', '#/auth-action?mode=resetPassword&oobCode=xyz')).toEqual({
      mode: 'resetPassword',
      oobCode: 'xyz',
    });
    expect(readActionParams('', '#/markets')).toEqual({ mode: '', oobCode: '' });
  });
});
