export function AboutSection() {
  const link = 'font-semibold text-leaf underline underline-offset-4';
  return (
    <div className="flex flex-col gap-2 text-small">
      <p>
        Weather and place search by{' '}
        <a className={link} href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Open-Meteo.com
        </a>{' '}
        (
        <a
          className={link}
          href="https://creativecommons.org/licenses/by/4.0/"
          target="_blank"
          rel="noreferrer"
        >
          CC BY 4.0
        </a>
        ). Place names from{' '}
        <a className={link} href="https://www.geonames.org/" target="_blank" rel="noreferrer">
          GeoNames
        </a>
        .
      </p>
      <p>Lettering: Fraunces and Figtree (SIL Open Font Licence). Icons: Lucide (ISC).</p>
      <p className="text-ink-muted">Version {__APP_VERSION__}</p>
    </div>
  );
}
