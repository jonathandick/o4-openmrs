import { Button, Form, InlineLoading, InlineNotification, TextInput } from '@carbon/react';
import { Search } from '@carbon/react/icons';
import { type SubmitEvent, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAuth } from '../auth.js';
import { type SearchResult, SEARCH_LIMIT, searchPatients } from '../data/index.js';
import { PatientBanner } from './patient-banner.js';

export const MIN_SEARCH_LENGTH = 2;

type SearchState =
  | { kind: 'idle' }
  | { kind: 'tooShort' }
  | { kind: 'searching' }
  | { kind: 'done'; query: string; result: SearchResult }
  | { kind: 'error'; message: string };

export function SearchPage() {
  const { handleSessionError } = useAuth();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const [text, setText] = useState(query);
  const [search, setSearch] = useState<SearchState>({ kind: 'idle' });

  useEffect(() => {
    setText(query);
    if (query === '') {
      setSearch({ kind: 'idle' });
      return;
    }
    if (query.length < MIN_SEARCH_LENGTH) {
      setSearch({ kind: 'tooShort' });
      return;
    }
    let cancelled = false;
    setSearch({ kind: 'searching' });
    searchPatients(query)
      .then((result) => {
        if (!cancelled) setSearch({ kind: 'done', query, result });
      })
      .catch((error: unknown) => {
        if (cancelled || handleSessionError(error)) return;
        setSearch({
          kind: 'error',
          message: error instanceof Error ? error.message : 'Search failed.',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [query, handleSessionError]);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = text.trim();
    if (trimmed.length < MIN_SEARCH_LENGTH) {
      setSearch({ kind: 'tooShort' });
      return;
    }
    setParams({ q: trimmed });
  }

  return (
    <div className="o4-stack">
      <h1 className="cds--type-heading-04">Find a patient</h1>
      <Form className="o4-search-form" role="search" onSubmit={submit}>
        <TextInput
          id="patient-search"
          labelText="Search by name or ID"
          value={text}
          autoComplete="off"
          onChange={(e) => {
            setText(e.target.value);
          }}
        />
        <Button type="submit" size="md" renderIcon={Search}>
          Search
        </Button>
      </Form>

      {search.kind === 'tooShort' && <p role="status">Type at least 2 characters.</p>}
      {search.kind === 'searching' && <InlineLoading description="Searching" />}
      {search.kind === 'error' && (
        <InlineNotification kind="error" role="alert" title={search.message} hideCloseButton />
      )}
      {search.kind === 'done' && search.result.patients.length === 0 && (
        <p role="status">No patients found for &apos;{search.query}&apos;.</p>
      )}
      {search.kind === 'done' && search.result.patients.length > 0 && (
        <>
          {search.result.more && (
            <p role="status">Showing the first {SEARCH_LIMIT} matches. Refine your search.</p>
          )}
          <h2 className="o4-results-heading">
            {search.result.patients.length}{' '}
            {search.result.patients.length === 1 ? 'search result' : 'search results'}
          </h2>
          <ul className="o4-results o4-card" aria-label="Matching patients">
            {search.result.patients.map((patient) => (
              <li key={patient.uuid}>
                <PatientBanner patient={patient} variant="result" />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
