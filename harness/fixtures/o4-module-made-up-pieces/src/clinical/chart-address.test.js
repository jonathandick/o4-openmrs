// The made-up pieces' own test, run by `npm run check:module`. Synthetic addresses only.
import { expect, test } from 'vitest';
import { patientOfAddress } from './chart-address.js';

test("gives the patient of a chart's address, and nothing for another", () => {
  expect(patientOfAddress('/openmrs/spa/patient/made-up/chart/made-up-record')).toBe('made-up');
  expect(patientOfAddress('/openmrs/spa/home')).toBeUndefined();
});
