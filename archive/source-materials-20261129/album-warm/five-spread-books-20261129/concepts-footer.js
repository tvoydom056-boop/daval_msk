
families.push({
  id: 'retro',
  title: 'СССР и 90-е',
  description: 'Плёночные снимки, вырезки, рисунки и тихие повседневные истории.'
});

export const concepts = [...baseConcepts, ...additionalAlbums].map(concept => ({
  ...concept,
  series: concept.series || 'warm',
  spreads: additionalSpreads[concept.id] || [{
    id: `${concept.id}--01`,
    title: concept.title,
    note: concept.note,
    artwork: concept.artwork
  }]
}));
