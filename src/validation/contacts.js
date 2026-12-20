import Joi from 'joi';

const contactFields = {
  name: Joi.string().trim().min(3).max(20),
  phoneNumber: Joi.string().trim().min(3).max(20),
  email: Joi.string().trim().min(3).max(20),
  isFavourite: Joi.boolean().strict(),
  contactType: Joi.string().min(3).max(20).valid('work', 'home', 'personal'),
};

export const createContactSchema = Joi.object({
  ...contactFields,
  name: contactFields.name.required(),
  phoneNumber: contactFields.phoneNumber.required(),
  contactType: contactFields.contactType.required(),
}).required();

export const updateContactSchema = Joi.object(contactFields).required();
