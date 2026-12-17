// What the page system keeps for each page (an "application") and each piece (a "parcel").

export type Status =
  | 'NOT_LOADED'
  | 'LOADING_SOURCE_CODE'
  | 'NOT_BOOTSTRAPPED'
  | 'BOOTSTRAPPING'
  | 'NOT_MOUNTED'
  | 'MOUNTING'
  | 'MOUNTED'
  | 'UPDATING'
  | 'UNMOUNTING'
  | 'LOAD_ERROR'
  | 'SKIP_BECAUSE_BROKEN';

export type Props = Record<string, unknown>;

/** A step of a part's life, as the part's own code gives it: one function, or a list. */
export type LifecycleFn = (props: Props) => unknown;
export type LifecycleInput = LifecycleFn | readonly LifecycleFn[];

/** The same, made into one function that always gives back a promise. */
export type Step = (props: Props) => Promise<unknown>;

export interface Part {
  kind: 'application' | 'parcel';
  name: string;
  status: Status;
  /** Pieces started from this part, by id. They are stopped with it. */
  parcels: Record<number, ParcelPart>;
  /** What the part is handed besides its own name: an object, or a function that makes one. */
  customProps: unknown;
  bootstrap?: Step;
  mount?: Step;
  unmount?: Step;
  update?: Step;
}

export interface ParcelPart extends Part {
  kind: 'parcel';
  id: number;
  unmountThisParcel: () => Promise<unknown>;
}
