import fs from 'node:fs/promises';
import handlebars from 'handlebars';

const templateUrl = new URL(
  '../templates/reset-password-email.html',
  import.meta.url,
);

export const renderResetEmail = async (data) => {
  const templateSource = await fs.readFile(templateUrl, 'utf8');
  return handlebars.compile(templateSource)(data);
};
