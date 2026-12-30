const secret = process.env.SESSION_SECRET;

if (!secret || secret.length < 32) {
  throw new Error('Configura SESSION_SECRET con al menos 32 caracteres en backend/.env.');
}

module.exports = secret;
