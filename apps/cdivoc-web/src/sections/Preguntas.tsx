import { useI18n } from '@/i18n'
const QUESTIONS = [
  ['¿Enviar la solicitud confirma mi servicio?', 'No. Recibimos sus datos, revisamos disponibilidad y le contactamos con la cotización. El servicio requiere confirmación posterior.'],
  ['¿Cómo conozco la tarifa?', 'Solicite una cotización con su ruta, horario, pasajeros y equipaje. Confirme con DIVOC las inclusiones y condiciones antes de aceptar.'],
  ['¿Con cuánta anticipación debo solicitar?', 'Comparta su fecha y horario para consultar disponibilidad. Si su salida está próxima, contacte a coordinación en el horario de atención.'],
  ['¿Qué hago si cambia mi vuelo?', 'Comparta su número de vuelo e informe cualquier cambio a coordinación para revisar los ajustes y sus condiciones.'],
  ['¿Puedo solicitar ida y regreso?', 'Sí. Active Añadir regreso para indicar ruta, fecha y hora. Ambos trayectos se revisan dentro de la misma solicitud.'],
  ['¿Qué debo considerar para cruzar a El Paso?', 'Consulte cobertura, documentación y condiciones con DIVOC. Línea Express está sujeta a restricciones y confirmación; solicitarla no garantiza su uso.'],
  ['¿Cómo puedo pagar?', 'Consulte los métodos de pago y cualquier anticipo aplicable al recibir su cotización. Enviar el formulario no genera un cobro.'],
  ['¿Cómo consulto la facturación?', 'Indique que requiere factura al solicitar el servicio. Consulte con DIVOC los datos, requisitos y plazos aplicables.'],
  ['¿Cómo cambio o cancelo mi servicio?', 'Contacte a DIVOC con su folio para revisar el cambio o la cancelación. Confirme las condiciones y posibles cargos de su cotización.'],
] as const
export default function Preguntas() {
  const { t } = useI18n()
  return <section id="preguntas" aria-labelledby="faq-heading" className="bg-divoc-sand px-6 py-cdivoc-section">
    <div className="mx-auto max-w-[1000px]">
      <h2 id="faq-heading" className="text-3xl font-medium tracking-tight text-divoc-navy sm:text-4xl">{t('Preguntas frecuentes')}</h2>
      <div className="mt-8 divide-y divide-line border-y border-line">{QUESTIONS.map(([question, answer]) => <details key={question} className="group py-5">
        <summary className="cursor-pointer text-base font-semibold leading-relaxed text-divoc-navy">{t(question)}</summary>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-content-secondary-on-tint">{t(answer)}</p>
      </details>)}</div>
    </div>
  </section>
}
