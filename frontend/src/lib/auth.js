import { CognitoUserPool, CognitoUser, AuthenticationDetails, CognitoUserAttribute } from 'amazon-cognito-identity-js';
import { getConfig } from './config';

// Two completely separate Cognito pools: 'user' (customers) and 'admin' (staff).
const pools = {};
function pool(kind) {
  if (!pools[kind]) {
    const c = getConfig();
    pools[kind] = new CognitoUserPool(
      kind === 'admin'
        ? { UserPoolId: c.adminPoolId, ClientId: c.adminPoolClientId }
        : { UserPoolId: c.userPoolId, ClientId: c.userPoolClientId },
    );
  }
  return pools[kind];
}

const norm = (email) => String(email).trim().toLowerCase();
const cognitoUser = (kind, email) => new CognitoUser({ Username: norm(email), Pool: pool(kind) });

export function friendlyError(err) {
  const code = err && (err.code || err.name);
  const map = {
    NotAuthorizedException: 'Incorrect email or password.',
    UserNotFoundException: 'Incorrect email or password.',
    UserNotConfirmedException: 'Please verify your email address first.',
    UsernameExistsException: 'An account with this email already exists.',
    CodeMismatchException: 'That verification code is not correct.',
    ExpiredCodeException: 'That code has expired. Please request a new one.',
    InvalidPasswordException: 'Password must be at least 8 characters with upper and lower case letters, a number and a symbol.',
    InvalidParameterException: (err && err.message) || 'Some of the details are not valid.',
    LimitExceededException: 'Too many attempts. Please wait a while and try again.',
    TooManyRequestsException: 'Too many attempts. Please wait a while and try again.',
    NewPasswordRequired: 'A new password is required. Please contact your administrator.',
  };
  return map[code] || (err && err.message) || 'Something went wrong. Please try again.';
}

export function signIn(kind, email, password) {
  return new Promise((resolve, reject) => {
    const user = cognitoUser(kind, email);
    user.authenticateUser(new AuthenticationDetails({ Username: norm(email), Password: password }), {
      onSuccess: resolve,
      onFailure: reject,
      newPasswordRequired: () => reject({ code: 'NewPasswordRequired' }),
    });
  });
}

export function getSession(kind) {
  return new Promise((resolve) => {
    const user = pool(kind).getCurrentUser();
    if (!user) return resolve(null);
    user.getSession((err, session) => (err || !session || !session.isValid() ? resolve(null) : resolve(session)));
  });
}

export async function getIdToken(kind) {
  const s = await getSession(kind);
  return s ? s.getIdToken().getJwtToken() : null;
}

export async function getClaims(kind) {
  const s = await getSession(kind);
  return s ? s.getIdToken().payload : null;
}

export function signOut(kind) {
  const user = pool(kind).getCurrentUser();
  if (user) user.signOut();
}

export function signUp({ name, email, phone, password }) {
  const attrs = [
    new CognitoUserAttribute({ Name: 'name', Value: name }),
    new CognitoUserAttribute({ Name: 'email', Value: norm(email) }),
    new CognitoUserAttribute({ Name: 'phone_number', Value: phone }),
  ];
  return new Promise((resolve, reject) => {
    pool('user').signUp(norm(email), password, attrs, null, (err, result) => (err ? reject(err) : resolve(result)));
  });
}

export const confirmSignUp = (email, code) =>
  new Promise((resolve, reject) => cognitoUser('user', email).confirmRegistration(code.trim(), true, (err, r) => (err ? reject(err) : resolve(r))));

export const resendCode = (email) =>
  new Promise((resolve, reject) => cognitoUser('user', email).resendConfirmationCode((err, r) => (err ? reject(err) : resolve(r))));

export const forgotPassword = (kind, email) =>
  new Promise((resolve, reject) => cognitoUser(kind, email).forgotPassword({ onSuccess: resolve, onFailure: reject, inputVerificationCode: resolve }));

export const confirmNewPassword = (kind, email, code, newPassword) =>
  new Promise((resolve, reject) => cognitoUser(kind, email).confirmPassword(code.trim(), newPassword, { onSuccess: resolve, onFailure: reject }));

// "9876543210" -> "+919876543210"; "+14155550123" stays; anything else is rejected.
export function normalizePhone(input) {
  const raw = String(input || '').replace(/[\s()-]/g, '');
  if (/^[6-9]\d{9}$/.test(raw)) return `+91${raw}`;
  if (/^\+[1-9]\d{7,14}$/.test(raw)) return raw;
  return null;
}

export const passwordProblem = (pw) => {
  if (pw.length < 8) return 'Password must be at least 8 characters.';
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw)) return 'Password needs upper and lower case letters.';
  if (!/\d/.test(pw)) return 'Password needs at least one number.';
  if (!/[^A-Za-z0-9]/.test(pw)) return 'Password needs at least one symbol (for example ! @ #).';
  return null;
};
