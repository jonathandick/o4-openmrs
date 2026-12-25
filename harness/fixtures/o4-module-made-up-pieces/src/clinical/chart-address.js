// The made-up pieces' clinical folder: one pure function, so that the module has a test of its own,
// as the command asks of every module. No library, no browser, no backend.

/** The patient whose chart an address is of; undefined when it is no chart's address. */
export function patientOfAddress(address) {
  return /\/patient\/([^/]+)\/chart/.exec(address)?.[1];
}
