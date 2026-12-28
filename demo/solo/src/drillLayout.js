// Distances are measured from the centre of the firing line (0,0).
// Everything at ground level inside the fence is a real range obstacle.
// Keep the central 20 metres clear across each moving target's full lane.
export const drillLayout=[
  ['sandbags',-4.45,-2.6,-.13],['sandbags',4.45,-2.6,.13],
  ['crate',-6.86,-2.16,.17],['crate',7.02,-2.09,-.14],
  ['tent',-13.72,.58,1.58],['truck',13.75,.68,-1.23],
  ['sandbags',-13.8,-7.34],['crate',13.9,-9.4,.3],
  ['palm',-14.42,-13.23],['palm',13.54,-13.21],
  ['tower',-13.73,-17.35,.27],['tent',13.93,-18.44,-.58],
  ['sandbags',-13.8,-24.02,.24],['crate',12.04,-27.12,-.25],
  ['truck',-13.77,-30.76,.43],['palm',13.55,-31.06],
  ['tent',-13.58,-41.26,.39],['palm',-14.3,-48.56],
  ['sandbags',13.33,-43.72,.18],['tower',13.6,-51.8,-.46],
  ['crate',-9.7,-54,.65],['crate',-11.36,-53.88,-.19],
  ['sandbags',-3.45,-55,-.05],['sandbags',3.45,-55,.05]
];
