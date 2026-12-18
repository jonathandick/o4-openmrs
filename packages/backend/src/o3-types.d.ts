// The one function of O3's framework this package uses, as O3 11 declares it. This repo's own
// type check does not have O3's libraries; a site's build compiles against the real one.
declare module '@openmrs/esm-framework' {
  export function openmrsFetch(
    path: string,
    fetchInit?: {
      method?: string;
      body?: object | string;
      headers?: Record<string, string>;
      signal?: AbortSignal;
    },
  ): Promise<Response & { data: unknown }>;
}
