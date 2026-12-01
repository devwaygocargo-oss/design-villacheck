export const contactFieldLimits = Object.freeze({
  name: 200,
  email: 254,
  phone: 30,
  subject: 160,
  message: 4000,
});
export const contactEvidenceMaxBytes = 1024 * 1024;
export const contactEvidenceTypes = Object.freeze(["application/pdf", "image/jpeg", "image/png"]);
