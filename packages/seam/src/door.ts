// The door (specs/o4-seam.md). Every O3 module asks for `@openmrs/esm-framework` by name; the
// build points that name here. Every name is passed straight through to O3's library, except
// the ones written out below, which O4 answers itself. A name written here wins over the same
// name from `export *`. The names written out are listed in ../seam.json ("doorAnswers"), which
// the build report repeats; door.test.ts holds the two together.
export * from '@openmrs/esm-framework/src/internal';
export {
  getLifecycle,
  getAsyncLifecycle,
  getSyncLifecycle,
  getAsyncLifecycle as getAsyncExtensionLifecycle,
} from './piece.ts';
