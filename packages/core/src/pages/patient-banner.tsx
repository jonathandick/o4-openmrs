import { GenderFemale, GenderMale } from '@carbon/react/icons';
import { Tag } from '@carbon/react';
import { formatAge, formatDate, patientAge, todayIn } from '@o4/clinical';
import { Link } from 'react-router';
import type { Identifier, Patient } from '../data/index.js';

function initials(patient: Patient): string {
  return [patient.givenName, patient.familyName]
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

function SexLabel({ sex }: { sex: Patient['sex'] }) {
  const Icon = sex === 'Male' ? GenderMale : sex === 'Female' ? GenderFemale : null;
  return (
    <span className="o4-sex">
      {Icon && <Icon size={16} aria-hidden="true" />}
      {sex}
    </span>
  );
}

export function IdentifierTag({ identifier }: { identifier: Identifier }) {
  return (
    <span className="o4-id-tag">
      {identifier.type}: <strong>{identifier.value}</strong>
    </span>
  );
}

/**
 * The patient banner, following O3's layout: avatar, name and sex, then age, date of birth
 * and identifiers. In search results the name links to the summary; on the summary it is the
 * page heading.
 */
export function PatientBanner({
  patient,
  variant,
}: {
  patient: Patient;
  variant: 'result' | 'heading';
}) {
  const age = formatAge(patientAge(patient, todayIn(new Date())));
  const identifiers = variant === 'result' ? patient.identifiers.slice(0, 1) : patient.identifiers;
  return (
    <div className="o4-banner">
      <div className="o4-avatar" aria-hidden="true">
        {initials(patient)}
      </div>
      <div>
        <div className="o4-banner-name">
          {variant === 'result' ? (
            <Link className="o4-name" to={`/patient/${patient.uuid}`}>
              {patient.fullName}
            </Link>
          ) : (
            <h1 className="o4-name">{patient.fullName}</h1>
          )}
          <SexLabel sex={patient.sex} />
          {patient.dead && (
            <Tag type="red" size="sm">
              Deceased
            </Tag>
          )}
        </div>
        <div className="o4-demographics">
          <span>{age}</span>
          <span className="o4-sep">
            {patient.birthDate ? formatDate(patient.birthDate) : 'Date of birth not recorded'}
            {patient.birthDate && patient.birthDateEstimated ? ' (estimated)' : ''}
          </span>
          {identifiers.map((id) => (
            <span key={`${id.type}:${id.value}`} className="o4-sep">
              <IdentifierTag identifier={id} />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
