const { currentBusinessDateTime } = require('../config/business-time');

const documentTypes = ['CC', 'CE', 'TI', 'Pasaporte', 'PPT'];
const validDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
  new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

function profileDetails(input, requireDocument) {
  const name = String(input.name || '').trim();
  const email = String(input.email || '').trim().toLowerCase();
  const phone = String(input.phone || '').trim();
  const documentType = String(input.documentType || '').trim();
  const documentNumber = String(input.documentNumber || '').trim().toUpperCase();
  const birthDate = String(input.birthDate || '').trim();
  const address = String(input.address || '').trim();
  const hasDocument = documentType || documentNumber;

  if (!name || name.length > 120 || !/^\S+@\S+\.\S+$/.test(email) || email.length > 255 ||
      !/^[+\d][\d\s()-]{6,29}$/.test(phone) || address.length > 255 ||
      (requireDocument && !hasDocument) ||
      (hasDocument && (!documentTypes.includes(documentType) || !/^[A-Z0-9-]{5,30}$/.test(documentNumber))) ||
      (birthDate && (!validDate(birthDate) || birthDate > currentBusinessDateTime().date))) {
    const error = new Error('Revisa nombre, correo, teléfono, documento y fecha de nacimiento.');
    error.status = 400;
    throw error;
  }

  return { name, email, phone, documentType: documentType || null,
    documentNumber: documentNumber || null, birthDate: birthDate || null, address };
}

module.exports = { profileDetails };
