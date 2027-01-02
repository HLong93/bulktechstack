import type { Translation } from './home';

type Pair = [string, string];
interface HomeCopy {
  title: string;
  description: string;
  h1: string;
  lead: string;
  csv: string;
  domain: string;
  english: string;
  example: string;
  caption: string;
  badges: string[];
  headings: [string, string, string, string];
  features: Pair[];
  steps: string[];
  offer: string;
  trust: string;
  pricing: string;
  faq: Pair[];
  navigation: string;
  legal: string;
  policies: [string, string, string, string, string];
  theme: string;
  skip: string;
}

// HLO-138: retain the local use cases and FAQs, but cover both DNS and CSV
// on each product home. The tools, sign-in and checkout remain in English.
export const copy: Record<Translation, HomeCopy> = {
  es: {
    title: 'Consultar registros DNS de un dominio o de una lista CSV | BulkTechStack',
    description: 'Comprueba los registros MX y DMARC de tus dominios y detecta indicios de los servicios que usan. Revisa un CSV sin perder los ID de tu CRM.',
    h1: '¿Adónde llega el correo de tu dominio tras la migración?',
    lead: 'Compara los registros MX y la política DMARC con los datos de tu proveedor. Si gestionas varias cuentas, revisa sus dominios en un solo CSV y conserva los ID de tu CRM.',
    csv: 'Revisar un CSV',
    domain: 'Consultar mi dominio',
    english: 'En inglés',
    example: 'Ejemplo de consulta DNS',
    caption: 'El servidor con prioridad 10 tiene preferencia sobre el de prioridad 20. La política DMARC se comprueba por separado.',
    badges: ['Registros DNS públicos', 'Hasta 10 dominios gratis por lote', 'Se conservan los ID del CSV'],
    headings: ['Qué puedes hacer', 'Cómo funciona', 'Precio y acceso', 'Preguntas frecuentes'],
    features: [
      ['La ruta de entrada', 'Con la guía de tu nuevo proveedor a mano, compara los destinos MX. Si ves dos servidores, revisa también la prioridad de cada uno.'],
      ['La política de tu dominio', 'Localiza el valor de p en DMARC. Así podrás distinguir una política de observación de una que pide rechazar mensajes.'],
      ['Datos antes que etiquetas', 'Si el nombre del servicio te sorprende, vuelve al registro publicado. Una pista de DNS no prueba qué contrato tienes activo.'],
      ['Una revisión para varias cuentas', 'Si dos delegaciones usan el mismo dominio, conserva ambas filas y sus ID al preparar la lista para la consulta.'],
    ],
    steps: [
      'Introduce un dominio propio o que tengas permiso para revisar. Si usas un CSV, selecciona la columna de dominios en la vista previa local.',
      'Compara los MX y la política DMARC con la configuración prevista. Para la consulta DNS se envían los dominios seleccionados a los servicios de resolución.',
      'Anota las diferencias o exporta el CSV y cruza los resultados con los ID de tu CRM.',
    ],
    offer: 'CSV Pack: 29 USD por 5 lotes de hasta 250 dominios únicos cada uno. Pago único, sin caducidad ni renovación.',
    trust: 'No necesitas iniciar sesión antes de pagar: los créditos se activan en este navegador y puedes guardar un enlace o código de recuperación opcional por correo.',
    pricing: 'Ver el CSV Pack',
    faq: [
      ['¿Consulto el dominio o la dirección de correo completa?', 'Solo el dominio. Para una dirección que acaba en @example.org, introduce example.org, sin el nombre del buzón.'],
      ['¿Qué MX tiene preferencia si hay varios?', 'El número más bajo tiene preferencia. Dos destinos con la misma prioridad pueden formar parte de la configuración prevista.'],
      ['¿Ver los MX nuevos confirma que ya recibo correo?', 'No. La consulta muestra registros públicos, no la entrega en tu buzón. Haz una prueba de recepción por separado.'],
      ['¿DMARC decide a qué servidor se envían los correos?', 'No. Los MX indican el destino. DMARC comunica cómo tratar los mensajes que no superan la validación de tu dominio.'],
      ['¿Qué significa p=none en DMARC?', 'El dominio no pide poner en cuarentena ni rechazar un mensaje por el mero hecho de fallar DMARC. El receptor puede aplicar sus propios filtros.'],
      ['¿Se modifica mi DNS al hacer la consulta?', 'No. Para cambiar un registro tienes que entrar en el panel de tu proveedor de DNS.'],
      ['¿Cuentan dos veces los dominios repetidos en el CSV?', 'No. Se cuentan dominios únicos, pero se mantiene la relación con las filas de origen. El lote gratuito admite hasta 10 dominios distintos.'],
      ['¿Cuándo se descuenta un lote del CSV Pack?', 'Solo si confirmas el lote de pago y termina con más de 10 resultados útiles. Si se detiene o falla, no se descuenta nada.'],
    ],
    navigation: 'En esta página',
    legal: 'Información legal y contacto',
    policies: ['Privacidad', 'Condiciones', 'Reembolsos', 'Cookies', 'Contacto'],
    theme: 'Cambiar entre tema claro y oscuro',
    skip: 'Ir al contenido',
  },
  de: {
    title: 'DNS-Einträge für einzelne Domains und CSV-Listen prüfen | BulkTechStack',
    description: 'Prüfen Sie öffentliche DNS-Einträge, vergleichen Sie MX und DMARC und gleichen Sie doppelte Domains in Ihrer CSV ab. Die Zuordnung zu Ihren CRM-IDs bleibt erhalten.',
    h1: 'Eine Domain, mehrere Kundennummern?',
    lead: 'Prüfen Sie die DNS-Einträge jeder Domain nur einmal und ordnen Sie die Ergebnisse wieder den richtigen Konten zu. Für eine einzelne Domain können Sie MX und DMARC auch ohne CSV abfragen.',
    csv: 'CSV prüfen',
    domain: 'Einzelne Domain prüfen',
    english: 'Auf Englisch',
    example: 'Beispiel für den CSV-Abgleich',
    caption: 'Zwei Konten, eine gemeinsame Domain. Beide Kundennummern bleiben im Export erhalten.',
    badges: ['Lokale CSV-Vorschau', '10 eindeutige Domains je Gratisdurchlauf', 'Konto-IDs bleiben erhalten'],
    headings: ['Funktionen im Überblick', 'So geht’s', 'Preis und Zugang', 'Häufige Fragen'],
    features: [
      ['Erst die Spalte prüfen', 'Stehen Website und E-Mail nebeneinander, wählen Sie die Spalte mit den Domains. Leere Einträge fallen vor dem Start auf.'],
      ['Eine Domain, zwei Standorte', 'Teilen sich zwei Niederlassungen eine Domain, bleiben beide Zeilen mit ihren eigenen IDs erhalten.'],
      ['Hinweise am Original prüfen', 'Vergleichen Sie den vermuteten Anbieter mit dem MX-Eintrag. Ein vorgeschalteter Mailfilter kann den eigentlichen Postfachanbieter verdecken.'],
      ['Zurück ins CRM', 'Nutzen Sie beim Abgleich der exportierten CSV die Konto-ID statt des Firmennamens. So bleiben auch gleichnamige Niederlassungen unterscheidbar.'],
    ],
    steps: [
      'Geben Sie eine eigene oder zur Prüfung freigegebene Domain ein oder wählen Sie eine CSV mit solchen Domains aus.',
      'Prüfen Sie bei einer CSV die Spaltenzuordnung und doppelte Hosts in der Vorschau.',
      'Starten Sie die DNS-Abfrage und gleichen Sie den Export über die Konto-IDs ab.',
    ],
    offer: 'CSV Pack: einmalig 29 USD für fünf Durchläufe mit je bis zu 250 eindeutigen Domains. Kein Abonnement.',
    trust: 'Kein Konto vor dem Kauf erforderlich: Das Guthaben wird direkt in diesem Browser aktiviert, optional mit E-Mail-Wiederherstellungslink oder Einlösecode. Bewahren Sie den Zahlungsbeleg auf.',
    pricing: 'CSV Pack ansehen',
    faq: [
      ['Bleibt die gesamte Prüfung auf meinem Rechner?', 'Nein. Die CSV wird lokal vorbereitet. Für die DNS-Abfrage werden die ausgewählten Domainnamen benötigt. Lassen Sie unnötige personenbezogene Daten vorab weg.'],
      ['Wie viele Domains kann ich kostenlos prüfen?', 'Bis zu zehn unterschiedliche Domains je Durchlauf. Mehrere Zeilen zum selben Host zählen nicht als mehrere Hosts.'],
      ['Was passiert mit einer doppelten Domain in der CSV?', 'Der Host wird für die Abfrage zusammengefasst. Die ursprünglichen Zeilen und ihre jeweiligen Konto-IDs bleiben für den Abgleich erhalten.'],
      ['Beweist ein MX-Eintrag, welcher Dienst im Einsatz ist?', 'Nein. Er zeigt das Ziel für eingehende E-Mails. Das kann auch ein vorgeschaltetes Gateway sein.'],
      ['Was bedeutet ein nicht eindeutiges Ergebnis?', 'Die öffentlichen Einträge reichen für eine sichere Zuordnung nicht aus. Lassen Sie den bisherigen CRM-Wert stehen, bis Sie ihn anderweitig geprüft haben.'],
      ['Wie viele Domains umfasst ein bezahlter Durchlauf?', 'Mit dem CSV Pack können Sie je Durchlauf bis zu 250 unterschiedliche Domains prüfen. Das Paket umfasst fünf Durchläufe.'],
      ['Wann wird ein Guthaben abgebucht?', 'Erst wenn ein bestätigter kostenpflichtiger Durchlauf mehr als zehn verwertbare Ergebnisse liefert. Abgebrochene oder fehlgeschlagene Durchläufe werden nicht berechnet.'],
      ['Verfällt das Restguthaben nach dem Quartal?', 'Nein. Ungenutzte Durchläufe verfallen nicht. Sie bleiben in diesem Browser aktiv und lassen sich jederzeit per optionalem E-Mail-Wiederherstellungslink oder Einlösecode wiederherstellen.'],
    ],
    navigation: 'Auf dieser Seite',
    legal: 'Rechtliches und Kontakt',
    policies: ['Datenschutz', 'Nutzungsbedingungen', 'Erstattungen', 'Cookies', 'Kontakt'],
    theme: 'Zwischen hellem und dunklem Design wechseln',
    skip: 'Zum Inhalt',
  },
};
