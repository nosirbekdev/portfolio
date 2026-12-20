import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateContactDto } from './contact.dto';

const errorsFor = (name: string) => {
  const dto = plainToInstance(CreateContactDto, {
    id: '00000000-0000-4000-8000-000000000001',
    name,
    email: 'ali@example.com',
    message: 'Salom, dunyo',
  });
  return validateSync(dto).map((e) => e.property);
};

describe('CreateContactDto name', () => {
  it('accepts an ordinary name in any script', () => {
    expect(errorsFor('Ali Valiyev')).toEqual([]);
    expect(errorsFor('Алишер Навоий')).toEqual([]);
    expect(errorsFor("G'ulom O'g'li")).toEqual([]);
  });

  it.each([
    ['a newline', 'Ali\nEmail: fake@example.com'],
    ['a carriage return', 'Ali\rValiyev'],
    ['a tab', 'Ali\tValiyev'],
    ['a NUL', 'Ali\u0000Valiyev'],
    ['a C1 control', 'Ali\u0085Valiyev'],
    ['a line separator', 'Ali\u2028Valiyev'],
  ])('rejects %s inside the name', (_label, name) => {
    expect(errorsFor(name)).toEqual(['name']);
  });

  it('still trims surrounding whitespace, including newlines', () => {
    expect(errorsFor('\n Ali Valiyev \r\n')).toEqual([]);
  });
});
