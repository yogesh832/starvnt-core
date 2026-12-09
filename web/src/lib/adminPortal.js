const partnerAdminHosts = ['partner.starvnt.com', 'localhost', '127.0.0.1', 'vendor.localhost'];

export function isAdminPortalHost(host) {
  return host === 'partner.starvnt.com' || showsStaffSignIn(host);
}

export function showsStaffSignIn(host) {
  return partnerAdminHosts.includes(host);
}
