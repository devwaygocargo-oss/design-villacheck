export function isMerchantWorkspacePage(page:string) {
  return page.startsWith("owner-") && !["owner-auth","owner-registration","owner-guide"].includes(page);
}
