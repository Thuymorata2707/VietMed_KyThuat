import { expect, it } from 'vitest';
import { engineerColumns } from './index';

it('separates the lead from collaborators by ID even with identical names', () => {
  const engineers = [{ id: 'b', name: 'Đức' }, { id: 'a', name: 'Đức' }];
  expect(engineerColumns({ engineerId: 'a', engineers, engineer: 'Đức, Đức' })).toEqual(['Đức', 'Đức']);
  expect(engineerColumns({ engineerId: null, engineers, engineer: 'Đức, Đức' })).toEqual(['', 'Đức, Đức']);
  expect(engineerColumns({ engineerId: 'b', engineer: 'Đức' })).toEqual(['Đức', '']);
});
