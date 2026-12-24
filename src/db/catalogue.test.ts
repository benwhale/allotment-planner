import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { Crop } from '../domain/types';
import { repo, useCatalogue } from '.';

it("follows the user's own crops and varieties", async () => {
  const { result } = renderHook(() => useCatalogue());
  expect(result.current).toBeUndefined();
  await waitFor(() => expect(result.current?.crop('leek')).toBeDefined());

  const oca: Crop = { ...(result.current?.crop('leek') as Crop), id: 'oca', name: 'Oca' };
  await act(() => repo.add('customCrops', { crop: oca }));
  await waitFor(() => expect(result.current?.crop('oca')?.name).toBe('Oca'));

  await act(() =>
    repo.add('customVarieties', { cropId: 'leek', variety: { id: 'mine', name: 'Mine' } }),
  );
  await waitFor(() => expect(result.current?.variety('leek', 'mine')?.name).toBe('Mine'));
});
