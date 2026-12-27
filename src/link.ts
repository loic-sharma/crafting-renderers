/**
 * The address of a page on this site, such as `lessons/11-stencil-then-cover/`.
 *
 * Relative links would break when a page is opened without its trailing slash.
 */
export const link = (page = '') => `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${page}`;
