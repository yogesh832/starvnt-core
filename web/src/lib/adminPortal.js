const vendorHost = 'vendor.starvnt.com';
export const VENDOR_ADMIN_LOGIN = `https://${vendorHost}/admin/login`;

export function isAdminPortalHost(host) {
  return [vendorHost, 'localhost', '127.0.0.1', 'vendor.localhost'].includes(host);
}
