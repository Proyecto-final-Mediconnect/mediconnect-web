import { describe, expect, it, vi } from 'vitest';
import { redirectOldDomain } from './redirectOldDomain';

function locationDe(url: string) {
  const { hostname, pathname, search, hash } = new URL(url);
  return { hostname, pathname, search, hash, replace: vi.fn() };
}

describe('redirectOldDomain', () => {
  it('test_should_keep_path_query_and_hash_given_old_domain', () => {
    const location = locationDe(
      'https://mediconnect-web-bigz.onrender.com/medipass/emergencia?codigo=AB12CD34#t=abc',
    );

    expect(redirectOldDomain(location)).toBe(true);
    expect(location.replace).toHaveBeenCalledExactlyOnceWith(
      'https://www.mediconnect.com.ar/medipass/emergencia?codigo=AB12CD34#t=abc',
    );
  });

  it.each([
    'https://www.mediconnect.com.ar/ingresar',
    'http://localhost:5173/ingresar',
    'https://otra-web.onrender.com/ingresar',
  ])('test_should_not_redirect_given_%s', (url) => {
    const location = locationDe(url);

    expect(redirectOldDomain(location)).toBe(false);
    expect(location.replace).not.toHaveBeenCalled();
  });
});
