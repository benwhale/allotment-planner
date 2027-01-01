/** Who the figures and the advice were checked against. */

const NAMES: Record<string, string> = {
  'rhs.org.uk': 'Royal Horticultural Society',
  'rhsplants.co.uk': 'RHS Plants',
  'johnnyseeds.com': 'Johnny’s Selected Seeds',
  'kingsseeds.com': 'Kings Seeds',
  'thompson-morgan.com': 'Thompson & Morgan',
  'dobies.co.uk': 'Dobies',
  'premierseedsdirect.com': 'Premier Seeds Direct',
  'jamiesonbrothers.com': 'Jamieson Brothers',
  'parkseed.com': 'Park Seed',
  'charlesdowding.co.uk': 'Charles Dowding',
  'sarahraven.com': 'Sarah Raven',
  'higgledygarden.com': 'Higgledy Garden',
  'gardenorganic.org.uk': 'Garden Organic',
  'gardenfocused.co.uk': 'Garden Focused',
  'nationalfruitcollection.org.uk': 'National Fruit Collection',
  'orangepippin.com': 'Orange Pippin',
  'chrisbowers.co.uk': 'Chris Bowers',
  'unwins.co.uk': 'Unwins',
  'mr-fothergills.co.uk': "Mr Fothergill's",
  'marshallsgarden.com': 'Marshalls',
  'dtbrownseeds.co.uk': 'DT Brown Seeds',
  'sowseeds.co.uk': 'Sow Seeds',
  'victoriananursery.co.uk': 'Victoriana Nursery',
  'thegarlicfarm.co.uk': 'The Garlic Farm',
  'gardenersworld.com': "BBC Gardeners' World",
  'fruitdisease.hutton.ac.uk': 'James Hutton Institute',
  'hse.gov.uk': 'Health and Safety Executive',
  'ipm.ucanr.edu': 'University of California',
  'extension.usu.edu': 'Utah State University',
  'extension.umd.edu': 'University of Maryland',
  'hgic.clemson.edu': 'Clemson University',
  'extension.umaine.edu': 'University of Maine',
  'pgro.org': 'Processors and Growers Research Organisation',
  'potatoes.ahdb.org.uk': 'Agriculture and Horticulture Development Board',
  'warwick.ac.uk': 'University of Warwick',
  'doi.org': 'Published research',
};

export interface Source {
  name: string;
  pages: string[];
}

/** The pages by who wrote them, in the order they are first named. */
export function sourcesOf(pages: readonly string[]): Source[] {
  const found = new Map<string, string[]>();
  for (const page of pages) {
    const host = new URL(page).host.replace(/^www\./, '');
    const name = NAMES[host] ?? host;
    found.set(name, [...(found.get(name) ?? []), page]);
  }
  return [...found].map(([name, those]) => ({ name, pages: those }));
}
