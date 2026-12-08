'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';

import { ConsultationRoom, ConsultationRoomFallback } from '@/components/consult/ConsultationRoom';

// D-06 — Téléconsultation côté PATIENT (salle Daily.co). La salle elle-même est
// partagée avec le médecin (`components/consult/ConsultationRoom`) : même endpoint
// de join, même bascule chat automatique en réseau faible.
// L'id de consultation est fourni en query (?id=…&doctor=…), depuis /patient/appointments.
function PatientTeleconsult() {
  const params = useSearchParams();
  const consultationId = params.get('id');
  // Médecin du RDV : le repli messagerie de la salle ouvre directement son fil.
  const doctor = params.get('doctor');
  return (
    <ConsultationRoom
      consultationId={consultationId}
      homePath="/patient"
      chatPath={doctor ? `/patient/chat?doctor=${encodeURIComponent(doctor)}` : '/patient/chat'}
    />
  );
}

export default function TeleconsultPage() {
  return (
    <Suspense fallback={<ConsultationRoomFallback />}>
      <PatientTeleconsult />
    </Suspense>
  );
}
