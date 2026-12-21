import Joi from 'joi';

const email = Joi.string().trim().lowercase().email().required();
const password = Joi.string()
  .custom((value, helpers) => {
    if (Buffer.byteLength(value, 'utf8') > 72) {
      return helpers.error('any.invalid');
    }
    return value;
  })
  .messages({ 'any.invalid': 'Password must not exceed 72 UTF-8 bytes' })
  .required();

export const registerUserSchema = Joi.object({
  name: Joi.string().trim().required(),
  email,
  password,
}).required();

export const loginUserSchema = Joi.object({ email, password }).required();

export const requestResetEmailSchema = Joi.object({ email }).required();

export const resetPasswordSchema = Joi.object({
  token: Joi.string().required(),
  password,
}).required();
