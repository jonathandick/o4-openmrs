// O4's shell: starts a site in place of O3's app shell (specs/o4-shell-stage-2.md).
//
// The built page calls `configure(settings)` and then `start(steps)` with this package's own
// exports. `steps` is the start-up as a named, ordered list, so that a check can run a changed
// copy of it.
export { configure, settings, type ShellSettings } from './settings.ts';
export { start, rowOf, runOf, type Step, type StartContext, type StepFunction } from './start.ts';
export { steps } from './steps.ts';
export { registerRoutesPage, type O4Route } from './steps/routes-page.tsx';
