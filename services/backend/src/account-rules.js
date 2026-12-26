// Input rules for accounts. Pure functions, the same as in the original auth service.
const EMAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@[^\s@<>()[\]\\,;:"]{1,190}\.[^\s@<>()[\]\\,;:"]{2,}$/;

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function validateRegistration(body) {
  const email = text(body?.email).toLowerCase();
  const name = text(body?.name);
  const password = typeof body?.password === 'string' ? body.password : '';
  const errors = [];

  if (!EMAIL.test(email)) errors.push('Enter a valid email address.');
  if (name.length < 2 || name.length > 80) errors.push('Name must be 2 to 80 characters.');
  if (password.length < 8 || password.length > 128) errors.push('Password must be 8 to 128 characters.');

  return { errors, value: { email, name, password } };
}

function validateLogin(body) {
  const email = text(body?.email).toLowerCase();
  const password = typeof body?.password === 'string' ? body.password : '';
  const errors = email && password ? [] : ['Email and password are required.'];
  return { errors, value: { email, password } };
}

module.exports = { validateRegistration, validateLogin };
