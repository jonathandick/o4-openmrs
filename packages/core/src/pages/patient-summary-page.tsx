import { InlineLoading, InlineNotification } from '@carbon/react';
import { formatAge, formatDate, patientAge, todayIn } from '@o4/clinical';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useAuth } from '../auth.js';
import { getPatient, NotFoundError, type Patient } from '../data/index.js';
import { PatientBanner } from './patient-banner.js';

type SummaryState =
  | { kind: 'loading' }
  | { kind: 'found'; patient: Patient }
  | { kind: 'notFound' }
  | { kind: 'error'; message: string };

export function PatientSummaryPage() {
  const { uuid = '' } = useParams();
  const { handleSessionError } = useAuth();
  const [summary, setSummary] = useState<SummaryState>({ kind: 'loading' });

  useEffect(() => {
    let cancelled = false;
    setSummary({ kind: 'loading' });
    getPatient(uuid)
      .then((patient) => {
        if (!cancelled) setSummary({ kind: 'found', patient });
      })
      .catch((error: unknown) => {
        if (cancelled || handleSessionError(error)) return;
        if (error instanceof NotFoundError) setSummary({ kind: 'notFound' });
        else
          setSummary({
            kind: 'error',
            message: error instanceof Error ? error.message : 'Could not load the patient.',
          });
      });
    return () => {
      cancelled = true;
    };
  }, [uuid, handleSessionError]);

  if (summary.kind === 'loading') return <InlineLoading description="Loading patient" />;
  if (summary.kind === 'error') {
    return <InlineNotification kind="error" role="alert" title={summary.message} hideCloseButton />;
  }
  if (summary.kind === 'notFound') {
    return (
      <div className="o4-stack">
        <h1 className="cds--type-heading-04">Patient not found.</h1>
        <p>
          <Link to="/">Back to search</Link>
        </p>
      </div>
    );
  }

  const { patient } = summary;
  const age = formatAge(patientAge(patient, todayIn(new Date())));
  return (
    <article className="o4-stack">
      <p>
        <Link to="/">Back to search</Link>
      </p>
      <div className="o4-card">
        <PatientBanner patient={patient} variant="heading" />
      </div>
      <section className="o4-card o4-section" aria-labelledby="details-heading">
        <h2 id="details-heading">Patient details</h2>
        <dl className="o4-details">
          <dt>Sex</dt>
          <dd>{patient.sex}</dd>
          <dt>Date of birth</dt>
          <dd>
            {patient.birthDate ? formatDate(patient.birthDate) : 'Not recorded'}
            {patient.birthDate && patient.birthDateEstimated ? ' (estimated)' : ''}
          </dd>
          <dt>{patient.dead ? 'Age at death' : 'Age'}</dt>
          <dd>{age}</dd>
          {patient.dead && (
            <>
              <dt>Date of death</dt>
              <dd>{patient.deathDate ? formatDate(patient.deathDate) : 'Not recorded'}</dd>
            </>
          )}
          <dt>Identifiers</dt>
          <dd>
            <ul className="o4-identifiers">
              {patient.identifiers.map((id) => (
                <li key={`${id.type}:${id.value}`}>
                  {id.type}: {id.value}
                </li>
              ))}
            </ul>
          </dd>
        </dl>
      </section>
    </article>
  );
}
