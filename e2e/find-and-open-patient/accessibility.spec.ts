// specs/find-and-open-patient.md, acceptance scenario 21 (accessibility).
// Each listed screen must pass axe's WCAG 2.1 AA rules with nothing found. No rule is
// disabled. All screens are checked before the one assertion, so a failure lists every
// screen that has a problem, not just the first.
import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { fixtureData } from '../fixtures/test-data.js';
import {
  adminUser,
  fillLogin,
  logIn,
  search,
  summaryHeading,
  summaryPath,
  usernameField,
  visiblePhrase,
} from './ui.js';

type AxeResults = Awaited<ReturnType<AxeBuilder['analyze']>>;
type AxeNode = AxeResults['violations'][number]['nodes'][number];

const wcag21aa = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

function describeNode(node: AxeNode): string {
  const target = node.target
    .map((part) => (typeof part === 'string' ? part : JSON.stringify(part)))
    .join(' ');
  const messages = [...node.any, ...node.all, ...node.none].map((check) => check.message);
  return `    at ${target}: ${messages.join(' / ') || (node.failureSummary ?? '')}`;
}

/** Problems axe finds on the page as it is now, one readable line per rule and element. */
async function axeProblems(page: Page, screen: string): Promise<string[]> {
  await page.waitForLoadState('networkidle');
  const results = await new AxeBuilder({ page }).withTags(wcag21aa).analyze();
  // axe files a contrast check under "incomplete" instead of "violations" when it cannot be
  // sure of the background, for example text on a position:fixed header. It still measures
  // the ratio: a planted bug (white user name on a white header, "1:1 contrast ratio") was
  // reported only there, so a check of violations alone passed it. The spec says text must
  // be readable, so an incomplete colour-contrast result counts as a failure too.
  const unsureContrast = results.incomplete.filter((rule) => rule.id === 'color-contrast');
  return [
    ...results.violations.map((rule) => ({ rule, kind: 'violation' })),
    ...unsureContrast.map((rule) => ({ rule, kind: 'incomplete (contrast not proven)' })),
  ].map(
    ({ rule, kind }) =>
      `${screen}: ${rule.id} [${kind}, ${rule.impact ?? 'no impact given'}] ${rule.help}\n` +
      rule.nodes.map(describeNode).join('\n'),
  );
}

test('21. Accessibility', { tag: '@release' }, async ({ page }) => {
  const { ama } = fixtureData().patients;
  const problems: string[] = [];

  await page.goto('login');
  await expect(usernameField(page)).toBeVisible();
  problems.push(...(await axeProblems(page, 'Login screen')));

  await fillLogin(page, adminUser, 'not-the-password');
  await expect(page.getByText('Wrong username or password.', { exact: true })).toBeVisible();
  problems.push(...(await axeProblems(page, 'Login screen with wrong password')));

  await logIn(page);
  await search(page, 'Testpatient');
  await expect(page.getByRole('link', { name: ama.fullName, exact: true })).toBeVisible();
  problems.push(...(await axeProblems(page, 'Search with results')));

  await search(page, 'Zzqxnotaname');
  await expect(
    page.getByText("No patients found for 'Zzqxnotaname'.", { exact: true }),
  ).toBeVisible();
  problems.push(...(await axeProblems(page, 'Search with no results')));

  await page.goto(summaryPath(ama.uuid));
  await expect(summaryHeading(page, ama.fullName)).toBeVisible();
  problems.push(...(await axeProblems(page, 'Ama Testpatient summary')));

  await page.goto(summaryPath('00000000-0000-4000-8000-0000000004e2'));
  await expect(visiblePhrase(page, 'Patient not found.')).toBeVisible();
  problems.push(...(await axeProblems(page, 'Patient not found')));

  expect(problems, `axe WCAG 2.1 AA problems:\n${problems.join('\n')}`).toEqual([]);
});
