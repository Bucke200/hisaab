// Only allow redirecting to an in-app path. Rejects protocol-relative URLs,
// backslashes (including percent-encoded ones) and ASCII control characters,
// then verifies the parsed URL stays on the current origin.
function hasUnsafeChars(value) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code === 0x5c || code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export function safeNext(rawNext) {
  if (
    typeof rawNext !== 'string' ||
    !rawNext.startsWith('/') ||
    rawNext.startsWith('//') ||
    hasUnsafeChars(rawNext)
  ) {
    return '/';
  }

  let url;
  try {
    url = new URL(rawNext, window.location.origin);
  } catch {
    return '/';
  }
  if (url.origin !== window.location.origin) return '/';

  let decodedPathname;
  try {
    decodedPathname = decodeURIComponent(url.pathname);
  } catch {
    return '/';
  }
  if (hasUnsafeChars(decodedPathname) || decodedPathname.startsWith('//')) {
    return '/';
  }

  return `${url.pathname}${url.search}${url.hash}`;
}
