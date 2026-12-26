import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { builtInProblems, problemById } from '@/data/problems';
import { countsAs, diseaseWords, hostsOf, rotationCheck, soilDiseases } from '@/domain/rotation';
import { testBed, testProblemLog, testRotation } from '@/test/growing';

const bed = testBed('Bed 1');
const { crop, crops } = builtInCatalogue;
const lasting = builtInProblems.filter((p) => (p.soilPersistenceYears ?? 0) > 1);

describe.each(lasting.map((p) => [p.id]))('%s in the soil', (problemId) => {
  const problemLogs = [testProblemLog('2026-07-01', problemId, { bedId: bed.id })];
  const found = soilDiseases(
    bed.id,
    testRotation([], { crops: crop, problemLogs, problems: problemById }),
  );

  it('keeps out in words what the check of a crop keeps out, and nothing else', () => {
    const [disease] = found;
    if (!disease) throw new Error('not found');
    const hosts = hostsOf(disease, crop);
    const named = crops.filter(
      (c) => hosts.groups.includes(countsAs(c)) || hosts.crops.some(({ id }) => id === c.id),
    );
    const ruledOut = crops.filter(
      (c) => rotationCheck({ crop: c, year: 2027 }, [], found).level === 'avoid',
    );
    expect(named.map((c) => c.id)).toEqual(ruledOut.map((c) => c.id));
    expect(diseaseWords(disease, 2027, crop)).toMatch(/^found here in 2026\. Keep .+ out until 20/);
    expect(diseaseWords(disease, 2027, crop)).not.toMatch(/the same crop|perennials/);
  });
});
